
use sqlx::{Pool, Sqlite, SqlitePool};
use uuid::Uuid;
use chrono::Utc;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub note_id: String,
    pub original_name: String,
    pub stored_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub mime_type: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub id: String,
    pub title: String,
    pub content: String,
    pub highlight_title: Option<String>,
    pub highlight_content: Option<String>,
    pub rank: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Backlink {
    pub note_id: String,
    pub note_title: String,
    pub snippet: String,
}

pub async fn init_db(db_path: &str) -> Result<Pool<Sqlite>, Box<dyn std::error::Error>> {
    let pool = SqlitePool::connect(&format!("sqlite:{}", db_path)).await?;
    
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT DEFAULT '',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        )
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS tags (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            created_at INTEGER NOT NULL
        )
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS note_tags (
            note_id TEXT NOT NULL,
            tag_id TEXT NOT NULL,
            PRIMARY KEY (note_id, tag_id),
            FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
            FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
        )
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            note_id TEXT NOT NULL,
            original_name TEXT NOT NULL,
            stored_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            mime_type TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
        )
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
            title,
            content,
            content='notes',
            content_rowid='rowid'
        )
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TRIGGER IF NOT EXISTS notes_fts_insert AFTER INSERT ON notes BEGIN
            INSERT INTO notes_fts(rowid, title, content) VALUES (new.rowid, new.title, new.content);
        END
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TRIGGER IF NOT EXISTS notes_fts_update AFTER UPDATE ON notes BEGIN
            UPDATE notes_fts SET title = new.title, content = new.content WHERE rowid = old.rowid;
        END
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TRIGGER IF NOT EXISTS notes_fts_delete AFTER DELETE ON notes BEGIN
            DELETE FROM notes_fts WHERE rowid = old.rowid;
        END
        "#
    )
    .execute(&pool)
    .await?;

    sqlx::query("CREATE INDEX IF NOT EXISTS idx_notes_title ON notes(title)")
        .execute(&pool)
        .await?;

    sqlx::query("CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC)")
        .execute(&pool)
        .await?;

    Ok(pool)
}

pub async fn get_all_notes(pool: &Pool<Sqlite>) -> Result<Vec<Note>, Box<dyn std::error::Error>> {
    let notes = sqlx::query_as!(
        Note,
        r#"SELECT id, title, content, created_at, updated_at FROM notes ORDER BY updated_at DESC"#
    )
    .fetch_all(pool)
    .await?;
    
    Ok(notes)
}

pub async fn get_note_by_id(pool: &Pool<Sqlite>, id: &str) -> Result<Option<Note>, Box<dyn std::error::Error>> {
    let note = sqlx::query_as!(
        Note,
        r#"SELECT id, title, content, created_at, updated_at FROM notes WHERE id = ?"#,
        id
    )
    .fetch_optional(pool)
    .await?;
    
    Ok(note)
}

pub async fn get_note_by_title(pool: &Pool<Sqlite>, title: &str) -> Result<Option<Note>, Box<dyn std::error::Error>> {
    let note = sqlx::query_as!(
        Note,
        r#"SELECT id, title, content, created_at, updated_at FROM notes WHERE title = ?"#,
        title
    )
    .fetch_optional(pool)
    .await?;
    
    Ok(note)
}

pub async fn create_note(pool: &Pool<Sqlite>, title: &str, content: &str) -> Result<Note, Box<dyn std::error::Error>> {
    let now = Utc::now().timestamp();
    let id = Uuid::new_v4().to_string();
    
    sqlx::query!(
        r#"INSERT INTO notes (id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"#,
        id,
        title,
        content,
        now,
        now
    )
    .execute(pool)
    .await?;
    
    Ok(Note {
        id,
        title: title.to_string(),
        content: content.to_string(),
        created_at: now,
        updated_at: now,
    })
}

pub async fn update_note(
    pool: &Pool<Sqlite>,
    id: &str,
    title: Option<&str>,
    content: Option<&str>,
) -> Result<Option<Note>, Box<dyn std::error::Error>> {
    let now = Utc::now().timestamp();
    
    if let Some(title) = title {
        sqlx::query!(
            r#"UPDATE notes SET title = ?, updated_at = ? WHERE id = ?"#,
            title,
            now,
            id
        )
        .execute(pool)
        .await?;
    }
    
    if let Some(content) = content {
        sqlx::query!(
            r#"UPDATE notes SET content = ?, updated_at = ? WHERE id = ?"#,
            content,
            now,
            id
        )
        .execute(pool)
        .await?;
    }
    
    get_note_by_id(pool, id).await
}

pub async fn delete_note(pool: &Pool<Sqlite>, id: &str) -> Result<bool, Box<dyn std::error::Error>> {
    let result = sqlx::query!(r#"DELETE FROM notes WHERE id = ?"#, id)
        .execute(pool)
        .await?;
    
    Ok(result.rows_affected() > 0)
}

pub async fn get_all_tags(pool: &Pool<Sqlite>) -> Result<Vec<Tag>, Box<dyn std::error::Error>> {
    let tags = sqlx::query_as!(
        Tag,
        r#"SELECT id, name, created_at FROM tags ORDER BY name"#
    )
    .fetch_all(pool)
    .await?;
    
    Ok(tags)
}

pub async fn create_tag(pool: &Pool<Sqlite>, name: &str) -> Result<Tag, Box<dyn std::error::Error>> {
    let existing = sqlx::query_as!(
        Tag,
        r#"SELECT id, name, created_at FROM tags WHERE name = ?"#,
        name
    )
    .fetch_optional(pool)
    .await?;
    
    if let Some(tag) = existing {
        return Ok(tag);
    }
    
    let now = Utc::now().timestamp();
    let id = Uuid::new_v4().to_string();
    
    sqlx::query!(
        r#"INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)"#,
        id,
        name,
        now
    )
    .execute(pool)
    .await?;
    
    Ok(Tag {
        id,
        name: name.to_string(),
        created_at: now,
    })
}

pub async fn add_tag_to_note(
    pool: &Pool<Sqlite>,
    note_id: &str,
    tag_id: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    sqlx::query!(
        r#"INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)"#,
        note_id,
        tag_id
    )
    .execute(pool)
    .await?;
    
    Ok(())
}

pub async fn remove_tag_from_note(
    pool: &Pool<Sqlite>,
    note_id: &str,
    tag_id: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    sqlx::query!(
        r#"DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?"#,
        note_id,
        tag_id
    )
    .execute(pool)
    .await?;
    
    Ok(())
}

pub async fn get_tags_for_note(
    pool: &Pool<Sqlite>,
    note_id: &str,
) -> Result<Vec<Tag>, Box<dyn std::error::Error>> {
    let tags = sqlx::query_as!(
        Tag,
        r#"
        SELECT t.id, t.name, t.created_at 
        FROM tags t
        JOIN note_tags nt ON t.id = nt.tag_id
        WHERE nt.note_id = ?
        ORDER BY t.name
        "#,
        note_id
    )
    .fetch_all(pool)
    .await?;
    
    Ok(tags)
}

pub async fn get_notes_by_tag(
    pool: &Pool<Sqlite>,
    tag_id: &str,
) -> Result<Vec<Note>, Box<dyn std::error::Error>> {
    let notes = sqlx::query_as!(
        Note,
        r#"
        SELECT n.id, n.title, n.content, n.created_at, n.updated_at
        FROM notes n
        JOIN note_tags nt ON n.id = nt.note_id
        WHERE nt.tag_id = ?
        ORDER BY n.updated_at DESC
        "#,
        tag_id
    )
    .fetch_all(pool)
    .await?;
    
    Ok(notes)
}

pub async fn get_tag_counts(pool: &Pool<Sqlite>) -> Result<Vec<(String, i64)>, Box<dyn std::error::Error>> {
    let counts = sqlx::query!(
        r#"
        SELECT tag_id, COUNT(*) as count
        FROM note_tags
        GROUP BY tag_id
        "#
    )
    .fetch_all(pool)
    .await?;
    
    Ok(counts.into_iter().map(|r| (r.tag_id, r.count)).collect())
}

pub async fn search_notes(
    pool: &Pool<Sqlite>,
    query: &str,
) -> Result<Vec<SearchResult>, Box<dyn std::error::Error>> {
    let results = sqlx::query!(
        r#"
        SELECT 
            n.id,
            n.title,
            n.content,
            notes_fts.rank
        FROM notes_fts
        JOIN notes n ON notes_fts.rowid = n.rowid
        WHERE notes_fts MATCH ?
        ORDER BY notes_fts.rank
        "#,
        query
    )
    .fetch_all(pool)
    .await?;
    
    Ok(results
        .into_iter()
        .map(|r| SearchResult {
            id: r.id,
            title: r.title.clone(),
            content: r.content.clone(),
            highlight_title: Some(r.title),
            highlight_content: Some(r.content),
            rank: r.rank,
        })
        .collect())
}

pub async fn get_backlinks(
    pool: &Pool<Sqlite>,
    note_title: &str,
) -> Result<Vec<Backlink>, Box<dyn std::error::Error>> {
    let pattern = format!("%[[{}]]%", note_title);

    let backlinks = sqlx::query!(
        r#"
        SELECT id, title, content
        FROM notes
        WHERE content LIKE ? AND title != ?
        "#,
        pattern,
        note_title
    )
    .fetch_all(pool)
    .await?;

    let results: Vec<Backlink> = backlinks
        .into_iter()
        .filter_map(|r| {
            let content = r.content;
            let link_pattern = format!("[[{}]]", note_title);

            if let Some(pos) = content.find(&link_pattern) {
                let start = if pos > 50 { pos - 50 } else { 0 };
                let end = std::cmp::min(content.len(), pos + link_pattern.len() + 50);

                let snippet = if start > 0 {
                    format!("...{}", &content[start..end])
                } else {
                    content[start..end].to_string()
                };

                let snippet = if end < content.len() {
                    format!("{}...", snippet)
                } else {
                    snippet
                };

                Some(Backlink {
                    note_id: r.id,
                    note_title: r.title,
                    snippet,
                })
            } else {
                None
            }
        })
        .collect();

    Ok(results)
}

pub async fn create_attachment(
    pool: &Pool<Sqlite>,
    note_id: &str,
    original_name: &str,
    stored_name: &str,
    file_path: &str,
    file_size: i64,
    mime_type: &str,
) -> Result<Attachment, Box<dyn std::error::Error>> {
    let now = Utc::now().timestamp();
    let id = Uuid::new_v4().to_string();
    
    sqlx::query!(
        r#"
        INSERT INTO attachments (id, note_id, original_name, stored_name, file_path, file_size, mime_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        "#,
        id,
        note_id,
        original_name,
        stored_name,
        file_path,
        file_size,
        mime_type,
        now
    )
    .execute(pool)
    .await?;
    
    Ok(Attachment {
        id,
        note_id: note_id.to_string(),
        original_name: original_name.to_string(),
        stored_name: stored_name.to_string(),
        file_path: file_path.to_string(),
        file_size,
        mime_type: mime_type.to_string(),
        created_at: now,
    })
}

pub async fn get_attachments_by_note(
    pool: &Pool<Sqlite>,
    note_id: &str,
) -> Result<Vec<Attachment>, Box<dyn std::error::Error>> {
    let attachments = sqlx::query_as!(
        Attachment,
        r#"
        SELECT id, note_id, original_name, stored_name, file_path, file_size, mime_type, created_at
        FROM attachments
        WHERE note_id = ?
        ORDER BY created_at DESC
        "#,
        note_id
    )
    .fetch_all(pool)
    .await?;
    
    Ok(attachments)
}
