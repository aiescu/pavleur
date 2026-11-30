//! Text from scanned PDFs and images with the OCR engine built into Windows (Windows.Media.Ocr).
//! Runs on this computer; uses the languages installed for the user's Windows profile.

#[cfg(windows)]
pub fn ocr_file(path: &str, is_pdf: bool) -> Result<String, String> {
    use windows::core::HSTRING;
    use windows::Data::Pdf::{PdfDocument, PdfPageRenderOptions};
    use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::{IRandomAccessStream, InMemoryRandomAccessStream};
    use windows::Storage::{FileAccessMode, StorageFile};

    const MAX_PAGES: u32 = 40;
    let e = |e: windows::core::Error| e.message().to_string();

    let engine = OcrEngine::TryCreateFromUserProfileLanguages()
        .map_err(|_| "Windows has no OCR language installed. Add a language with OCR in Settings > Time & language.".to_string())?;
    let max_dim = OcrEngine::MaxImageDimension().unwrap_or(10_000);

    let recognize = |stream: &IRandomAccessStream| -> Result<String, String> {
        let decoder = BitmapDecoder::CreateAsync(stream).map_err(e)?.get().map_err(e)?;
        let bmp = decoder.GetSoftwareBitmapAsync().map_err(e)?.get().map_err(e)?;
        let bmp = SoftwareBitmap::ConvertWithAlpha(&bmp, BitmapPixelFormat::Bgra8, BitmapAlphaMode::Premultiplied).map_err(e)?;
        if bmp.PixelWidth().map_err(e)? as u32 > max_dim || bmp.PixelHeight().map_err(e)? as u32 > max_dim {
            return Err(format!("The image is larger than {} pixels on a side", max_dim));
        }
        let result = engine.RecognizeAsync(&bmp).map_err(e)?.get().map_err(e)?;
        let mut text = String::new();
        for line in result.Lines().map_err(e)? {
            text.push_str(&line.Text().map_err(e)?.to_string());
            text.push('\n');
        }
        Ok(text)
    };

    let abs = std::fs::canonicalize(path).map_err(|err| err.to_string())?;
    let abs = abs.to_string_lossy().trim_start_matches(r"\\?\").replace('/', "\\");
    let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(abs)).map_err(e)?.get().map_err(e)?;

    if !is_pdf {
        let stream: IRandomAccessStream = file.OpenAsync(FileAccessMode::Read).map_err(e)?.get().map_err(e)?;
        return recognize(&stream);
    }

    let doc = PdfDocument::LoadFromFileAsync(&file).map_err(e)?.get().map_err(e)?;
    let pages = doc.PageCount().map_err(e)?.min(MAX_PAGES);
    let mut out = String::new();
    for i in 0..pages {
        let page = doc.GetPage(i).map_err(e)?;
        let size = page.Size().map_err(e)?;
        // About 200 dpi: PDF sizes are in 96-dpi units.
        let scale = (200.0 / 96.0_f32).min(max_dim as f32 / size.Width.max(size.Height).max(1.0));
        let opts = PdfPageRenderOptions::new().map_err(e)?;
        opts.SetDestinationWidth((size.Width * scale) as u32).map_err(e)?;
        let mem = InMemoryRandomAccessStream::new().map_err(e)?;
        page.RenderWithOptionsToStreamAsync(&mem, &opts).map_err(e)?.get().map_err(e)?;
        let stream: IRandomAccessStream = windows::core::Interface::cast(&mem).map_err(e)?;
        out.push_str(&recognize(&stream)?);
        out.push('\n');
    }
    Ok(out)
}

#[cfg(not(windows))]
pub fn ocr_file(_path: &str, _is_pdf: bool) -> Result<String, String> {
    Err("OCR is only available on Windows in this build".into())
}
