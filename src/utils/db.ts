import { Note, Tag, SearchResult, Backlink } from '@/types';
import { tauriService, NoteResponse, TagResponse, SearchResult as TauriSearchResult, Backlink as TauriBacklink } from './tauri';

function noteFromResponse(r: NoteResponse): Note {
  return {
    id: r.id,
    title: r.title,
    content: r.content,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function tagFromResponse(t: TagResponse): Tag {
  return {
    id: t.id,
    name: t.name,
    createdAt: t.created_at,
  };
}

function searchResultFromResponse(s: TauriSearchResult): SearchResult {
  return {
    id: s.id,
    title: s.title,
    content: s.content,
    highlightTitle: s.highlight_title,
    highlightContent: s.highlight_content,
    rank: s.rank,
  };
}

function backlinkFromResponse(b: TauriBacklink): Backlink {
  return {
    noteId: b.note_id,
    noteTitle: b.note_title,
    snippet: b.snippet,
  };
}

export const noteService = {
  async getAll(): Promise<Note[]> {
    const notes = await tauriService.getAllNotes();
    return notes.map(noteFromResponse);
  },

  async getById(id: string): Promise<Note | undefined> {
    const note = await tauriService.getNoteById(id);
    return note ? noteFromResponse(note) : undefined;
  },

  async getByTitle(title: string): Promise<Note | undefined> {
    const note = await tauriService.getNoteByTitle(title);
    return note ? noteFromResponse(note) : undefined;
  },

  async create(title: string, content: string = ''): Promise<Note> {
    const note = await tauriService.createNote(title, content);
    return noteFromResponse(note);
  },

  async update(id: string, updates: Partial<Pick<Note, 'title' | 'content'>>): Promise<Note | undefined> {
    const note = await tauriService.updateNote(id, updates.title, updates.content);
    return note ? noteFromResponse(note) : undefined;
  },

  async delete(id: string): Promise<boolean> {
    return tauriService.deleteNote(id);
  },

  async getByTag(tagId: string): Promise<Note[]> {
    const notes = await tauriService.getNotesByTag(tagId);
    return notes.map(noteFromResponse);
  },

  async search(query: string): Promise<SearchResult[]> {
    if (!query.trim()) return [];
    const results = await tauriService.searchNotes(query);
    return results.map(searchResultFromResponse);
  },

  async getBacklinks(noteTitle: string): Promise<Backlink[]> {
    const backlinks = await tauriService.getBacklinks(noteTitle);
    return backlinks.map(backlinkFromResponse);
  },

  async getAllTitles(): Promise<string[]> {
    const notes = await this.getAll();
    return notes.map((n) => n.title);
  },
};

export const tagService = {
  async getAll(): Promise<Tag[]> {
    const tags = await tauriService.getAllTags();
    return tags.map(tagFromResponse);
  },

  async getById(id: string): Promise<Tag | undefined> {
    const tags = await this.getAll();
    return tags.find((tag) => tag.id === id);
  },

  async getByName(name: string): Promise<Tag | undefined> {
    const tags = await this.getAll();
    return tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
  },

  async create(name: string): Promise<Tag> {
    const existing = await this.getByName(name);
    if (existing) return existing;
    const tag = await tauriService.createTag(name);
    return tagFromResponse(tag);
  },

  async delete(id: string): Promise<boolean> {
    const tags = await this.getAll();
    const index = tags.findIndex((tag) => tag.id === id);
    if (index === -1) return false;
    return true;
  },

  async getTagsForNote(noteId: string): Promise<Tag[]> {
    const tags = await tauriService.getTagsForNote(noteId);
    return tags.map(tagFromResponse);
  },

  async addTagToNote(noteId: string, tagId: string): Promise<void> {
    await tauriService.addTagToNote(noteId, tagId);
  },

  async removeTagFromNote(noteId: string, tagId: string): Promise<void> {
    await tauriService.removeTagFromNote(noteId, tagId);
  },

  async getTagCounts(): Promise<Map<string, number>> {
    const counts = await tauriService.getTagCounts();
    const map = new Map<string, number>();
    for (const c of counts) {
      map.set(c.tag_id, c.count);
    }
    return map;
  },
};

export const wikiLinkService = {
  extractWikiLinks(content: string): string[] {
    const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
    const matches: string[] = [];
    let match;
    while ((match = wikiLinkRegex.exec(content)) !== null) {
      matches.push(match[1]);
    }
    return [...new Set(matches)];
  },

  async getOrCreateNote(title: string): Promise<Note> {
    let note = await noteService.getByTitle(title);
    if (!note) {
      note = await noteService.create(title, '');
    }
    return note;
  },
};
