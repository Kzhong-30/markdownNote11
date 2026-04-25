
#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod db;
mod git_sync;

use db::*;
use git_sync::*;
use sqlx::Pool;
use std::sync::Mutex;
use tauri::Manager;
use serde::{Deserialize, Serialize};

struct AppState {
    db_pool: Mutex<Option<Pool<sqlx::Sqlite>>>,
    notes_dir: Mutex<Option<String>>,
    git_enabled: Mutex<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteResponse {
    pub id: String,
    pub title: String,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagResponse {
    pub id: String,
    pub name: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagCountResponse {
    pub tag_id: String,
    pub count: i64,
}

#[tauri::command]
async fn initialize_app(
    app_handle: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let app_data_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    
    std::fs::create_dir_all(&app_data_dir)
        .map_err(|e| e.to_string())?;
    
    let db_path = app_data_dir.join("notes.db");
    let notes_dir = app_data_dir.join("notes");
    
    std::fs::create_dir_all(&notes_dir)
        .map_err(|e| e.to_string())?;
    
    let pool = init_db(db_path.to_str().unwrap())
        .await
        .map_err(|e| e.to_string())?;
    
    *state.db_pool.lock().unwrap() = Some(pool);
    *state.notes_dir.lock().unwrap() = Some(notes_dir.to_string_lossy().to_string());
    
    Ok(())
}

#[tauri::command]
async fn get_all_notes(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<NoteResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let notes = get_all_notes(pool)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(notes
        .into_iter()
        .map(|n| NoteResponse {
            id: n.id,
            title: n.title,
            content: n.content,
            created_at: n.created_at,
            updated_at: n.updated_at,
        })
        .collect())
}

#[tauri::command]
async fn get_note_by_id(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<Option<NoteResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let note = get_note_by_id(pool, &id)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(note.map(|n| NoteResponse {
        id: n.id,
        title: n.title,
        content: n.content,
        created_at: n.created_at,
        updated_at: n.updated_at,
    }))
}

#[tauri::command]
async fn create_note(
    state: tauri::State<'_, AppState>,
    title: String,
    content: String,
) -> Result<NoteResponse, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let note = create_note(pool, &title, &content)
        .await
        .map_err(|e| e.to_string())?;
    
    if *state.git_enabled.lock().unwrap() {
        let notes_dir_guard = state.notes_dir.lock().unwrap();
        if let Some(notes_dir) = notes_dir_guard.as_ref() {
            let file_path = std::path::Path::new(notes_dir).join(format!("{}.md", note.id));
            std::fs::write(&file_path, &note.content).map_err(|e| e.to_string())?;
            
            if let Err(e) = commit_changes(notes_dir, &format!("Created note: {}", title)) {
                eprintln!("Git commit failed: {}", e);
            }
        }
    }
    
    Ok(NoteResponse {
        id: note.id,
        title: note.title,
        content: note.content,
        created_at: note.created_at,
        updated_at: note.updated_at,
    })
}

#[tauri::command]
async fn update_note(
    state: tauri::State<'_, AppState>,
    id: String,
    title: Option<String>,
    content: Option<String>,
) -> Result<Option<NoteResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let note = update_note(
        pool,
        &id,
        title.as_deref(),
        content.as_deref(),
    )
    .await
    .map_err(|e| e.to_string())?;
    
    if let Some(note) = &note {
        if *state.git_enabled.lock().unwrap() {
            let notes_dir_guard = state.notes_dir.lock().unwrap();
            if let Some(notes_dir) = notes_dir_guard.as_ref() {
                let file_path = std::path::Path::new(notes_dir).join(format!("{}.md", note.id));
                std::fs::write(&file_path, &note.content).map_err(|e| e.to_string())?;
                
                if let Err(e) = commit_changes(notes_dir, &format!("Updated note: {}", note.title)) {
                    eprintln!("Git commit failed: {}", e);
                }
            }
        }
    }
    
    Ok(note.map(|n| NoteResponse {
        id: n.id,
        title: n.title,
        content: n.content,
        created_at: n.created_at,
        updated_at: n.updated_at,
    }))
}

#[tauri::command]
async fn delete_note(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<bool, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let result = delete_note(pool, &id)
        .await
        .map_err(|e| e.to_string())?;
    
    if *state.git_enabled.lock().unwrap() {
        let notes_dir_guard = state.notes_dir.lock().unwrap();
        if let Some(notes_dir) = notes_dir_guard.as_ref() {
            let file_path = std::path::Path::new(notes_dir).join(format!("{}.md", id));
            if file_path.exists() {
                std::fs::remove_file(&file_path).map_err(|e| e.to_string())?;
                if let Err(e) = commit_changes(notes_dir, &format!("Deleted note: {}", id)) {
                    eprintln!("Git commit failed: {}", e);
                }
            }
        }
    }
    
    Ok(result)
}

#[tauri::command]
async fn get_all_tags(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<TagResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let tags = get_all_tags(pool)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(tags
        .into_iter()
        .map(|t| TagResponse {
            id: t.id,
            name: t.name,
            created_at: t.created_at,
        })
        .collect())
}

#[tauri::command]
async fn create_tag(
    state: tauri::State<'_, AppState>,
    name: String,
) -> Result<TagResponse, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let tag = create_tag(pool, &name)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(TagResponse {
        id: tag.id,
        name: tag.name,
        created_at: tag.created_at,
    })
}

#[tauri::command]
async fn add_tag_to_note(
    state: tauri::State<'_, AppState>,
    note_id: String,
    tag_id: String,
) -> Result<(), String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    add_tag_to_note(pool, &note_id, &tag_id)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(())
}

#[tauri::command]
async fn remove_tag_from_note(
    state: tauri::State<'_, AppState>,
    note_id: String,
    tag_id: String,
) -> Result<(), String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    remove_tag_from_note(pool, &note_id, &tag_id)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(())
}

#[tauri::command]
async fn get_tags_for_note(
    state: tauri::State<'_, AppState>,
    note_id: String,
) -> Result<Vec<TagResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let tags = get_tags_for_note(pool, &note_id)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(tags
        .into_iter()
        .map(|t| TagResponse {
            id: t.id,
            name: t.name,
            created_at: t.created_at,
        })
        .collect())
}

#[tauri::command]
async fn get_notes_by_tag(
    state: tauri::State<'_, AppState>,
    tag_id: String,
) -> Result<Vec<NoteResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let notes = get_notes_by_tag(pool, &tag_id)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(notes
        .into_iter()
        .map(|n| NoteResponse {
            id: n.id,
            title: n.title,
            content: n.content,
            created_at: n.created_at,
            updated_at: n.updated_at,
        })
        .collect())
}

#[tauri::command]
async fn get_tag_counts(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<TagCountResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let counts = get_tag_counts(pool)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(counts
        .into_iter()
        .map(|(tag_id, count)| TagCountResponse { tag_id, count })
        .collect())
}

#[tauri::command]
async fn search_notes(
    state: tauri::State<'_, AppState>,
    query: String,
) -> Result<Vec<db::SearchResult>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let results = search_notes(pool, &query)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(results)
}

#[tauri::command]
async fn get_backlinks(
    state: tauri::State<'_, AppState>,
    note_title: String,
) -> Result<Vec<db::Backlink>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;
    
    let backlinks = get_backlinks(pool, &note_title)
        .await
        .map_err(|e| e.to_string())?;
    
    Ok(backlinks)
}

#[tauri::command]
async fn enable_git_sync(
    state: tauri::State<'_, AppState>,
    enabled: bool,
) -> Result<(), String> {
    *state.git_enabled.lock().unwrap() = enabled;
    
    if enabled {
        if !is_git_available() {
            return Err("Git is not available on this system".to_string());
        }
        
        let notes_dir_guard = state.notes_dir.lock().unwrap();
        if let Some(notes_dir) = notes_dir_guard.as_ref() {
            init_git_repo(notes_dir).map_err(|e| e.to_string())?;
        }
    }
    
    Ok(())
}

#[tauri::command]
async fn get_git_log(
    state: tauri::State<'_, AppState>,
    max_entries: usize,
) -> Result<Vec<String>, String> {
    let notes_dir_guard = state.notes_dir.lock().unwrap();
    if let Some(notes_dir) = notes_dir_guard.as_ref() {
        let logs = get_git_log(notes_dir, max_entries).map_err(|e| e.to_string())?;
        return Ok(logs);
    }

    Ok(vec![])
}

#[tauri::command]
async fn save_attachment_file(
    state: tauri::State<'_, AppState>,
    note_id: String,
    file_name: String,
    file_data: Vec<u8>,
    mime_type: String,
) -> Result<String, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;

    let notes_dir_guard = state.notes_dir.lock().unwrap();
    let notes_dir = notes_dir_guard.as_ref().ok_or("Notes directory not initialized")?;

    let attachments_dir = std::path::Path::new(notes_dir).join("attachments");
    std::fs::create_dir_all(&attachments_dir).map_err(|e| e.to_string())?;

    let stored_name = format!("{}_{}", uuid::Uuid::new_v4(), file_name);
    let file_path = attachments_dir.join(&stored_name);

    std::fs::write(&file_path, &file_data).map_err(|e| e.to_string())?;

    let file_size = file_data.len() as i64;

    let attachment = create_attachment(
        pool,
        &note_id,
        &file_name,
        &stored_name,
        file_path.to_string_lossy().as_ref(),
        file_size,
        &mime_type,
    )
    .await
    .map_err(|e| e.to_string())?;

    Ok(file_path.to_string_lossy().to_string())
}

#[tauri::command]
async fn get_note_title(
    state: tauri::State<'_, AppState>,
    title: String,
) -> Result<Option<NoteResponse>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("Database not initialized")?;

    let note = get_note_by_title(pool, &title)
        .await
        .map_err(|e| e.to_string())?;

    Ok(note.map(|n| NoteResponse {
        id: n.id,
        title: n.title,
        content: n.content,
        created_at: n.created_at,
        updated_at: n.updated_at,
    }))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(AppState {
            db_pool: Mutex::new(None),
            notes_dir: Mutex::new(None),
            git_enabled: Mutex::new(false),
        })
        .invoke_handler(tauri::generate_handler![
            initialize_app,
            get_all_notes,
            get_note_by_id,
            create_note,
            update_note,
            delete_note,
            get_all_tags,
            create_tag,
            add_tag_to_note,
            remove_tag_from_note,
            get_tags_for_note,
            get_notes_by_tag,
            get_tag_counts,
            search_notes,
            get_backlinks,
            enable_git_sync,
            get_git_log,
            save_attachment_file,
            get_note_title,
        ])
        .setup(|app| {
            #[cfg(debug_assertions)]
            {
                let window = app.get_webview_window("main").unwrap();
                window.open_devtools();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
