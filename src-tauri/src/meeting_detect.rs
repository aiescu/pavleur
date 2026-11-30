//! Meeting detection on Windows: a known meeting app or meeting tab is open on screen.
//! Reads visible window titles and the process list through the Windows API; nothing leaves the computer.

#[cfg(windows)]
mod win {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
    };

    fn exe_of(pid: u32) -> String {
        unsafe {
            let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return String::new();
            };
            let mut buf = [0u16; 512];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                h,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(h);
            if !ok {
                return String::new();
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
            path.rsplit('\\').next().unwrap_or("").to_string()
        }
    }

    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let out = &mut *(lparam.0 as *mut Vec<(String, String)>);
        if IsWindowVisible(hwnd).as_bool() {
            let mut buf = [0u16; 512];
            let n = GetWindowTextW(hwnd, &mut buf);
            if n > 0 {
                let mut pid = 0u32;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                out.push((exe_of(pid), String::from_utf16_lossy(&buf[..n as usize]).to_lowercase()));
            }
        }
        BOOL(1)
    }

    /// (process exe, window title) for every visible titled window.
    pub fn windows() -> Vec<(String, String)> {
        let mut out: Vec<(String, String)> = Vec::new();
        unsafe {
            let _ = EnumWindows(Some(collect), LPARAM(&mut out as *mut _ as isize));
        }
        out
    }

    /// Lower-case exe names of all running processes.
    pub fn processes() -> Vec<String> {
        let mut names = Vec::new();
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return names;
            };
            let mut e = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            if Process32FirstW(snap, &mut e).is_ok() {
                loop {
                    let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
                    names.push(String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase());
                    if Process32NextW(snap, &mut e).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
        }
        names
    }
}

/// Pure matching, kept separate so it can be unit tested.
pub fn match_meeting(windows: &[(String, String)], processes: &[String]) -> Option<String> {
    // Zoom starts CptHost.exe only while a meeting is running.
    if processes.iter().any(|p| p == "cpthost.exe") {
        return Some("Zoom".into());
    }
    const BROWSERS: [&str; 6] = ["chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "opera.exe", "arc.exe"];
    for (exe, title) in windows {
        let browser = BROWSERS.contains(&exe.as_str());
        if exe == "zoom.exe" && title.starts_with("zoom meeting") {
            return Some("Zoom".into());
        }
        if browser && title.starts_with("meet - ") {
            return Some("Google Meet".into());
        }
        if (exe == "ms-teams.exe" || exe == "teams.exe" || browser)
            && title.contains("microsoft teams")
            && (title.contains("meeting") || title.contains("call"))
        {
            return Some("Microsoft Teams".into());
        }
        if title.contains("webex") && title.contains("meeting") {
            return Some("Webex".into());
        }
        if exe == "slack.exe" && title.contains("huddle") {
            return Some("Slack huddle".into());
        }
    }
    None
}

/// Returns the name of the meeting app that looks active, if any.
#[tauri::command]
pub async fn detect_meeting() -> Option<String> {
    #[cfg(windows)]
    {
        tokio::task::spawn_blocking(|| match_meeting(&win::windows(), &win::processes()))
            .await
            .ok()
            .flatten()
    }
    #[cfg(not(windows))]
    {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::match_meeting;
    fn w(e: &str, t: &str) -> (String, String) {
        (e.into(), t.into())
    }
    #[test]
    fn detects_and_ignores() {
        assert_eq!(match_meeting(&[w("chrome.exe", "meet - abc-defg-hij - google chrome")], &[]), Some("Google Meet".into()));
        assert_eq!(match_meeting(&[w("chrome.exe", "google meet - google chrome")], &[]), None);
        assert_eq!(match_meeting(&[], &["cpthost.exe".into()]), Some("Zoom".into()));
        assert_eq!(match_meeting(&[w("ms-teams.exe", "meeting with sam | microsoft teams")], &[]), Some("Microsoft Teams".into()));
        assert_eq!(match_meeting(&[w("ms-teams.exe", "chat | microsoft teams")], &[]), None);
        assert_eq!(match_meeting(&[w("slack.exe", "huddle in #eng - slack")], &[]), Some("Slack huddle".into()));
        assert_eq!(match_meeting(&[w("notepad.exe", "meet - notes.txt")], &[]), None);
    }
}
