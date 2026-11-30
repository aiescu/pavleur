use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow};
use windows::Win32::UI::WindowsAndMessaging::{
    SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
};

pub struct ScreenSharing(pub Mutex<bool>);

fn apply<R: Runtime>(window: &WebviewWindow<R>, hidden: bool) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    let affinity = if hidden { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE };
    // The handle belongs to this live top-level Tauri window.
    unsafe { SetWindowDisplayAffinity(hwnd, affinity) }.map_err(|error| error.to_string())
}

pub fn initialize_window<R: Runtime>(window: &WebviewWindow<R>) -> Result<(), String> {
    let state = window.state::<ScreenSharing>();
    let hidden = state.0.lock().map_err(|error| error.to_string())?;
    apply(window, *hidden)
}

#[tauri::command]
pub fn screen_share_hidden(window: WebviewWindow) -> Result<bool, String> {
    let state = window.state::<ScreenSharing>();
    let hidden = state.0.lock().map_err(|error| error.to_string())?;
    apply(&window, *hidden)?;
    Ok(*hidden)
}

#[tauri::command]
pub fn set_screen_share_hidden(app: AppHandle, hidden: bool) -> Result<bool, String> {
    let state = app.state::<ScreenSharing>();
    let mut previous = state.0.lock().map_err(|error| error.to_string())?;
    let mut updated = Vec::new();
    for window in app.webview_windows().into_values() {
        if let Err(error) = apply(&window, hidden) {
            for window in updated { apply(&window, *previous)?; }
            return Err(error);
        }
        updated.push(window);
    }
    *previous = hidden;
    app.emit("screen-share-visibility", hidden).map_err(|error| error.to_string())?;
    Ok(hidden)
}
