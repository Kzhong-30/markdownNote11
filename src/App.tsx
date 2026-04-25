import { useState, useEffect, useCallback } from 'react';
import NoteEditor from '@/components/NoteEditor';
import NoteList from '@/components/NoteList';
import TagCloud from '@/components/TagCloud';
import SearchBar from '@/components/SearchBar';
import BacklinkPanel from '@/components/BacklinkPanel';
import { Note, Tag, SearchResult, Backlink } from '@/types';
import { noteService, tagService } from '@/utils/db';
import { tauriService } from '@/utils/tauri';

function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagCounts, setTagCounts] = useState<Map<string, number>>(new Map());
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [missingNoteTitle, setMissingNoteTitle] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const allNotes = await noteService.getAll();
      const allTags = await tagService.getAll();
      const counts = await tagService.getTagCounts();

      setNotes(allNotes);
      setTags(allTags);
      setTagCounts(counts);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        await tauriService.initializeApp();
        await loadData();
      } catch (error) {
        console.error('Failed to initialize app:', error);
        setIsLoading(false);
      }
    };
    init();
  }, [loadData]);

  useEffect(() => {
    if (selectedNote) {
      noteService.getBacklinks(selectedNote.title).then(setBacklinks).catch(console.error);
    } else {
      setBacklinks([]);
    }
  }, [selectedNote, notes]);

  const createNote = async (title: string, content: string = '') => {
    if (!title.trim()) return;

    try {
      const existingNote = await noteService.getByTitle(title.trim());
      if (existingNote) {
        setSelectedNote(existingNote);
        return;
      }

      const note = await noteService.create(title.trim(), content);
      setSelectedNote(note);
      await loadData();
      setNewNoteTitle('');
      setShowCreateModal(false);
    } catch (error) {
      console.error('Failed to create note:', error);
    }
  };

  const handleNoteUpdate = async (updatedNote: Note) => {
    setSelectedNote(updatedNote);
    await loadData();
  };

  const handleNoteTitleChange = async (_noteId: string, _newTitle: string) => {
    await loadData();
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await noteService.delete(noteId);
      if (selectedNote?.id === noteId) {
        setSelectedNote(null);
      }
      await loadData();
    } catch (error) {
      console.error('Failed to delete note:', error);
    }
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const results = await noteService.search(query);
      setSearchResults(results);
    } catch (error) {
      console.error('Failed to search:', error);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchResults(null);
  };

  const handleWikiLinkClick = async (title: string) => {
    try {
      const note = await noteService.getByTitle(title);
      if (note) {
        setSelectedNote(note);
        setSearchQuery('');
        setSearchResults(null);
      } else {
        setMissingNoteTitle(title);
      }
    } catch (error) {
      console.error('Failed to handle wiki link:', error);
    }
  };

  const handleSelectNote = async (noteId: string) => {
    try {
      const note = await noteService.getById(noteId);
      if (note) {
        setSelectedNote(note);
      }
    } catch (error) {
      console.error('Failed to select note:', error);
    }
  };

  const allNoteTitles = notes.map((n) => n.title);

  if (isLoading) {
    return (
      <div className='h-screen flex items-center justify-center bg-gray-50'>
        <div className='text-center'>
          <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500 mx-auto mb-4'></div>
          <p className='text-gray-600'>加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className='h-screen flex bg-white overflow-hidden'>
      <div className={`${sidebarCollapsed ? 'w-0' : 'w-80'} flex flex-col border-r border-gray-200 bg-gray-50 transition-all duration-300 overflow-hidden`}>
        <div className='p-4 border-b border-gray-200 bg-white'>
          <div className='flex items-center justify-between mb-4'>
            <h1 className='text-lg font-semibold text-gray-800 flex items-center gap-2'>
              <svg className='w-5 h-5 text-primary-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' />
              </svg>
              Markdown 笔记
            </h1>
            <button onClick={() => setShowCreateModal(true)} className='p-2 rounded-lg bg-primary-500 text-white hover:bg-primary-600 transition-colors' title='新建笔记'>
              <svg className='w-4 h-4' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M12 4v16m8-8H4' />
              </svg>
            </button>
          </div>
          <SearchBar onSearch={handleSearch} onClear={handleClearSearch} hasSearchQuery={searchQuery.length > 0} />
        </div>

        {!searchQuery && <TagCloud tags={tags} tagCounts={tagCounts} selectedTagId={selectedTagId} onSelectTag={setSelectedTagId} />}

        <div className='flex-1 flex flex-col overflow-hidden'>
          {!searchQuery && (
            <div className='px-4 py-2 bg-gray-100 border-b border-gray-200 flex items-center justify-between'>
              <span className='text-xs font-medium text-gray-500'>{notes.length} 篇笔记</span>
            </div>
          )}
          {searchQuery && (
            <div className='px-4 py-2 bg-gray-100 border-b border-gray-200'>
              <span className='text-xs font-medium text-gray-500'>搜索结果: {searchResults?.length || 0} 篇笔记</span>
            </div>
          )}

          <NoteList
            notes={notes}
            selectedNoteId={selectedNote?.id || null}
            onSelectNote={(note) => {
              setSelectedNote(note);
              setSearchQuery('');
              setSearchResults(null);
            }}
            onDeleteNote={handleDeleteNote}
            searchResults={searchResults}
          />
        </div>

        {selectedNote && !searchQuery && <BacklinkPanel backlinks={backlinks} onNoteClick={handleSelectNote} />}
      </div>

      <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className='absolute left-0 top-1/2 transform -translate-y-1/2 z-10 bg-white border border-gray-200 rounded-r-lg p-1 hover:bg-gray-50 transition-colors shadow-sm' style={{ left: sidebarCollapsed ? '0' : '320px' }}>
        <svg className={`w-4 h-4 text-gray-500 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} fill='none' stroke='currentColor' viewBox='0 0 24 24'>
          <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M15 19l-7-7 7-7' />
        </svg>
      </button>

      <NoteEditor note={selectedNote} onNoteUpdate={handleNoteUpdate} onNoteTitleChange={handleNoteTitleChange} onWikiLinkClick={handleWikiLinkClick} allNoteTitles={allNoteTitles} />

      {showCreateModal && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50'>
          <div className='bg-white rounded-xl shadow-2xl w-96 p-6'>
            <h2 className='text-lg font-semibold text-gray-800 mb-4'>新建笔记</h2>
            <input
              type='text'
              value={newNoteTitle}
              onChange={(e) => setNewNoteTitle(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter') await createNote(newNoteTitle);
                if (e.key === 'Escape') {
                  setShowCreateModal(false);
                  setNewNoteTitle('');
                }
              }}
              placeholder='输入笔记标题...'
              className='w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-400'
              autoFocus
            />
            <div className='flex justify-end gap-3 mt-4'>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setNewNoteTitle('');
                }}
                className='px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors'
              >
                取消
              </button>
              <button onClick={() => createNote(newNoteTitle)} disabled={!newNoteTitle.trim()} className='px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'>
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {missingNoteTitle && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50'>
          <div className='bg-white rounded-xl shadow-2xl w-96 p-6'>
            <div className='text-center'>
              <div className='mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-yellow-100 mb-4'>
                <svg className='h-6 w-6 text-yellow-600' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                  <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z' />
                </svg>
              </div>
              <h2 className='text-lg font-semibold text-gray-800 mb-2'>笔记不存在</h2>
              <p className='text-gray-600 mb-6'>
                笔记 <span className='font-medium text-gray-800'>「{missingNoteTitle}」</span> 不存在，是否创建？
              </p>
            </div>
            <div className='flex justify-end gap-3'>
              <button onClick={() => setMissingNoteTitle(null)} className='px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors'>
                取消
              </button>
              <button
                onClick={async () => {
                  await createNote(missingNoteTitle);
                  setMissingNoteTitle(null);
                }}
                className='px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors'
              >
                创建笔记
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
