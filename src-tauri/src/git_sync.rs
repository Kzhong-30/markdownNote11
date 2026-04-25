use chrono::Utc;
use std::path::Path;
use std::process::Command;

pub fn init_git_repo(repo_path: &str) -> Result<(), Box<dyn std::error::Error>> {
    let path = Path::new(repo_path);

    if !path.exists() {
        std::fs::create_dir_all(path)?;
    }

    let git_dir = path.join(".git");
    if git_dir.exists() {
        return Ok(());
    }

    let status = Command::new("git").arg("init").current_dir(path).status()?;

    if !status.success() {
        return Err("Failed to initialize git repository".into());
    }

    let status = Command::new("git")
        .args(["config", "user.email", "markdown-notes@local"])
        .current_dir(path)
        .status()?;

    if !status.success() {
        eprintln!("Warning: Failed to set git user.email");
    }

    let status = Command::new("git")
        .args(["config", "user.name", "Markdown Notes"])
        .current_dir(path)
        .status()?;

    if !status.success() {
        eprintln!("Warning: Failed to set git user.name");
    }

    Ok(())
}

pub fn commit_changes(repo_path: &str, message: &str) -> Result<bool, Box<dyn std::error::Error>> {
    let path = Path::new(repo_path);

    let status = Command::new("git")
        .args(["add", "."])
        .current_dir(path)
        .status()?;

    if !status.success() {
        return Err("Failed to add files to git".into());
    }

    let output = Command::new("git")
        .args(["status", "--porcelain"])
        .current_dir(path)
        .output()?;

    if output.stdout.is_empty() {
        return Ok(false);
    }

    let timestamp = Utc::now().format("%Y-%m-%d %H:%M:%S");
    let commit_message = format!("{} - {}", message, timestamp);

    let status = Command::new("git")
        .args(["commit", "-m", &commit_message])
        .current_dir(path)
        .status()?;

    Ok(status.success())
}

pub fn get_git_log(
    repo_path: &str,
    max_entries: usize,
) -> Result<Vec<String>, Box<dyn std::error::Error>> {
    let path = Path::new(repo_path);

    let output = Command::new("git")
        .args(["log", "--oneline", "-n", &max_entries.to_string()])
        .current_dir(path)
        .output()?;

    let logs = String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(|s| s.to_string())
        .collect();

    Ok(logs)
}

pub fn is_git_available() -> bool {
    Command::new("git")
        .arg("--version")
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}
