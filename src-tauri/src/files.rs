//! Files library: pick documents and extract their text locally (txt, md, csv, json, pdf, docx, pptx, xlsx).
//! Nothing is uploaded; the text is stored in the local database by the frontend.

use serde::Serialize;
use std::io::Read;
use std::path::Path;

const MAX_BYTES: u64 = 50 * 1024 * 1024;
/// Very long documents keep their beginning and end, like a reader skimming.
const MAX_CHARS: usize = 200_000;

#[derive(Serialize)]
pub struct ExtractedFile {
    path: String,
    name: String,
    size: u64,
    kind: String,
    text: String,
    truncated: bool,
}

#[tauri::command]
pub async fn files_pick() -> Vec<String> {
    rfd::AsyncFileDialog::new()
        .set_title("Add files to Pavleur")
        .add_filter("Documents", &["pdf", "txt", "md", "markdown", "csv", "json", "docx", "pptx", "xlsx", "log", "html", "png", "jpg", "jpeg", "bmp", "tif", "tiff"])
        .pick_files()
        .await
        .map(|files| files.into_iter().map(|f| f.path().to_string_lossy().to_string()).collect())
        .unwrap_or_default()
}

/// Text from the XML parts of an Office file (word/document.xml, ppt/slides/*.xml, xl/sharedStrings.xml).
fn office_text(path: &Path, parts: &dyn Fn(&str) -> bool) -> Result<String, String> {
    let file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipArchive::new(file).map_err(|e| format!("Not a valid Office file: {}", e))?;
    let mut names: Vec<String> = (0..zip.len()).filter_map(|i| zip.by_index(i).ok().and_then(|f| f.name().ok().map(|n| n.to_string()))).collect();
    names.sort_by_key(|n| {
        // slide2 before slide10
        let digits: String = n.chars().filter(|c| c.is_ascii_digit()).collect();
        (n.chars().filter(|c| !c.is_ascii_digit()).collect::<String>(), digits.parse::<u32>().unwrap_or(0))
    });
    let mut out = String::new();
    for name in names.into_iter().filter(|n| parts(n)) {
        let mut xml = String::new();
        if let Ok(mut f) = zip.by_name(&name) {
            let _ = f.read_to_string(&mut xml);
        }
        // Paragraph and row ends become new lines, every tag is dropped.
        let xml = xml
            .replace("</w:p>", "\n")
            .replace("</a:p>", "\n")
            .replace("</si>", "\n")
            .replace("<w:tab/>", "\t");
        let mut in_tag = false;
        for c in xml.chars() {
            match c {
                '<' => in_tag = true,
                '>' => in_tag = false,
                _ if !in_tag => out.push(c),
                _ => {}
            }
        }
        out.push('\n');
    }
    Ok(out
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'"))
}

fn trim_long(text: String) -> (String, bool) {
    let chars: Vec<char> = text.chars().collect();
    if chars.len() <= MAX_CHARS {
        return (text, false);
    }
    let head: String = chars[..MAX_CHARS * 2 / 3].iter().collect();
    let tail: String = chars[chars.len() - MAX_CHARS / 3..].iter().collect();
    (format!("{}\n\n[... middle of the document left out ...]\n\n{}", head, tail), true)
}

#[tauri::command]
pub async fn files_extract(path: String) -> Result<ExtractedFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&path);
        let meta = std::fs::metadata(p).map_err(|e| format!("Cannot read the file: {}", e))?;
        if meta.len() > MAX_BYTES {
            return Err("The file is larger than 50 MB".into());
        }
        let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
        let text = match ext.as_str() {
            "pdf" => {
                let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
                let text = pdf_extract::extract_text_from_mem(&bytes).unwrap_or_default();
                // Scanned PDFs have no text layer (or only a few stray characters): read them with OCR.
                if text.split_whitespace().count() < 5 {
                    crate::ocr::ocr_file(&path, true).map_err(|e| format!("Could not read this PDF: {}", e))?
                } else {
                    text
                }
            }
            "png" | "jpg" | "jpeg" | "bmp" | "tif" | "tiff" => crate::ocr::ocr_file(&path, false)?,
            "docx" => office_text(p, &|n| n == "word/document.xml")?,
            "pptx" => office_text(p, &|n| n.starts_with("ppt/slides/slide") && n.ends_with(".xml"))?,
            "xlsx" => office_text(p, &|n| n == "xl/sharedStrings.xml")?,
            _ => {
                let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
                String::from_utf8_lossy(&bytes).to_string()
            }
        };
        let text = text.replace('\r', "").replace('\u{0}', "");
        if text.trim().is_empty() {
            return Err("No text found in this file, even with OCR.".into());
        }
        let (text, truncated) = trim_long(text);
        Ok(ExtractedFile { path: path.clone(), name, size: meta.len(), kind: ext, text, truncated })
    })
    .await
    .map_err(|e| e.to_string())?
}
