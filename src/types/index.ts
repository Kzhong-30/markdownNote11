export interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: number;
}

export interface NoteTag {
  noteId: string;
  tagId: string;
}

export interface SearchResult {
  id: string;
  title: string;
  content: string;
  highlightTitle?: string;
  highlightContent?: string;
  rank?: number;
}

export interface Backlink {
  noteId: string;
  noteTitle: string;
  snippet: string;
}

export interface Attachment {
  id: string;
  noteId: string;
  originalName: string;
  storedName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  createdAt: number;
}
