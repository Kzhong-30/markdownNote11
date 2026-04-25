import { invoke } from '@tauri-apps/api/core';

export interface NoteResponse {
  id: string;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
}

export interface TagResponse {
  id: string;
  name: string;
  created_at: number;
}

export interface TagCountResponse {
  tag_id: string;
  count: number;
}

export interface SearchResult {
  id: string;
  title: string;
  content: string;
  highlight_title?: string;
  highlight_content?: string;
  rank?: number;
}

export interface Backlink {
  note_id: string;
  note_title: string;
  snippet: string;
}

export const tauriService = {
  async initializeApp(): Promise<void> {
    await invoke('initialize_app');
  },

  async getAllNotes(): Promise<NoteResponse[]> {
    return invoke<NoteResponse[]>('get_all_notes');
  },

  async getNoteById(id: string): Promise<NoteResponse | null> {
    return invoke<NoteResponse | null>('get_note_by_id', { id });
  },

  async getNoteByTitle(title: string): Promise<NoteResponse | null> {
    return invoke<NoteResponse | null>('get_note_by_title', { title });
  },

  async createNote(title: string, content: string = ''): Promise<NoteResponse> {
    return invoke<NoteResponse>('create_note', { title, content });
  },

  async updateNote(id: string, title?: string, content?: string): Promise<NoteResponse | null> {
    return invoke<NoteResponse | null>('update_note', { id, title, content });
  },

  async deleteNote(id: string): Promise<boolean> {
    return invoke<boolean>('delete_note', { id });
  },

  async getAllTags(): Promise<TagResponse[]> {
    return invoke<TagResponse[]>('get_all_tags');
  },

  async createTag(name: string): Promise<TagResponse> {
    return invoke<TagResponse>('create_tag', { name });
  },

  async addTagToNote(noteId: string, tagId: string): Promise<void> {
    return invoke<void>('add_tag_to_note', { noteId, tagId });
  },

  async removeTagFromNote(noteId: string, tagId: string): Promise<void> {
    return invoke<void>('remove_tag_from_note', { noteId, tagId });
  },

  async getTagsForNote(noteId: string): Promise<TagResponse[]> {
    return invoke<TagResponse[]>('get_tags_for_note', { noteId });
  },

  async getNotesByTag(tagId: string): Promise<NoteResponse[]> {
    return invoke<NoteResponse[]>('get_notes_by_tag', { tagId });
  },

  async getTagCounts(): Promise<TagCountResponse[]> {
    return invoke<TagCountResponse[]>('get_tag_counts');
  },

  async searchNotes(query: string): Promise<SearchResult[]> {
    return invoke<SearchResult[]>('search_notes', { query });
  },

  async getBacklinks(noteTitle: string): Promise<Backlink[]> {
    return invoke<Backlink[]>('get_backlinks', { noteTitle });
  },

  async enableGitSync(enabled: boolean): Promise<void> {
    return invoke<void>('enable_git_sync', { enabled });
  },

  async getGitLog(maxEntries: number): Promise<string[]> {
    return invoke<string[]>('get_git_log', { maxEntries });
  },

  async saveAttachmentFile(noteId: string, fileName: string, fileData: number[], mimeType: string): Promise<string> {
    return invoke<string>('save_attachment_file', {
      noteId,
      fileName,
      fileData,
      mimeType,
    });
  },
};
