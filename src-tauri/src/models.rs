use serde::{Deserialize, Serialize};

/// データベース保存および Tauri IPC やり取りで共通使用するスニペット構造体。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Snippet {
    /// 定型文の一意な識別ID
    pub id: usize,
    /// 定型文のタイトル
    pub title: String,
    /// 定型文の本文
    pub content: String,
    /// 定型文の補足・説明テキスト
    #[serde(default)]
    pub description: String,
    /// 作成日時 (ISO 8601 フォーマット)
    #[serde(alias = "created_at")]
    pub created_at: String,
    /// 最終更新日時 (ISO 8601 フォーマット)
    #[serde(alias = "updated_at")]
    pub updated_at: String,
    /// 論理削除日時 (`Option<String>`)
    #[serde(default, alias = "deleted_at")]
    pub deleted_at: Option<String>,
    /// 論理削除フラグ (true の場合ゴミ箱内)
    #[serde(default, alias = "is_deleted")]
    pub is_deleted: bool,
    /// 関連付けられたタグリスト
    #[serde(default)]
    pub tags: Vec<String>,
    /// 最上部ピン留め表示フラグ
    #[serde(default, alias = "is_pinned")]
    pub is_pinned: bool,
    /// コピー累計回数
    #[serde(default, alias = "copy_count")]
    pub copy_count: u32,
    /// コピーにより節約された推定短縮時間（秒単位）
    #[serde(default, alias = "saved_time_sec")]
    pub saved_time_sec: u32,
}

/// おすすめタグの提案結果を表す構造体。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedTag {
    /// 提案するタグ名
    pub tag: String,
    /// スコア（テキスト一致スコア、一致なしの場合は全体使用頻度）
    pub score: usize,
}

/// Rustバックエンドでの検索・フィルタリング・ソート結果を表す構造体。
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    /// 絞り込みおよびソート済みのスニペットリスト。
    pub filtered_snippets: Vec<Snippet>,
    /// バックエンドでのクエリ検索処理時間（ミリ秒単位）。
    pub query_time_ms: f64,
}

/// よく使われる定型文の簡易情報
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TopSnippet {
    pub id: usize,
    pub title: String,
    pub copy_count: u32,
    pub saved_time_sec: u32,
}

/// データベース全体の統計・アナリティクス情報を表す構造体。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SnippetStats {
    /// 総スニペット件数
    pub total_count: usize,
    /// 有効なスニペット件数
    pub active_count: usize,
    /// 論理削除済みスニペット件数
    pub deleted_count: usize,
    /// 総コピー回数
    pub total_copies: u32,
    /// 累計節約時間（秒）
    pub total_saved_sec: u32,
    /// 概算ファイルサイズ（KB）
    pub kb_size: String,
    /// コピー回数の多いトップ3スニペット
    pub top_snippets: Vec<TopSnippet>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_snippet_deserialization_with_missing_fields() {
        let json_str = r#"[{"id": 99, "title": "Minimal", "content": "Minimal Content", "createdAt": "2026-07-23", "updatedAt": "2026-07-23"}]"#;
        let list: Vec<Snippet> = serde_json::from_str(json_str).expect("Deserialization failed");
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].id, 99);
        assert_eq!(list[0].title, "Minimal");
        assert_eq!(list[0].description, "");
        assert!(!list[0].is_deleted);
        assert!(!list[0].is_pinned);
        assert_eq!(list[0].copy_count, 0);
        assert_eq!(list[0].saved_time_sec, 0);
        assert!(list[0].tags.is_empty());
        assert!(list[0].deleted_at.is_none());
    }

    #[test]
    fn test_snippet_snake_case_aliases() {
        let json_str = r#"[{"id": 1, "title": "Alias", "content": "Body", "created_at": "2026-07-23", "updated_at": "2026-07-24", "is_pinned": true, "copy_count": 3, "saved_time_sec": 12}]"#;
        let list: Vec<Snippet> = serde_json::from_str(json_str).expect("Deserialization failed");
        assert_eq!(list.len(), 1);
        assert!(list[0].is_pinned);
        assert_eq!(list[0].copy_count, 3);
        assert_eq!(list[0].saved_time_sec, 12);
    }
}
