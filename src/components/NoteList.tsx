import React from 'react';
import { Note } from '@/types';

interface NoteListProps {
  notes: Note[];
  selectedNoteId: string | null;
  onSelectNote: (note: Note) => void;
  onDeleteNote: (noteId: string) => void;
  searchResults: Array<{ id: string; highlightTitle?: string; highlightContent?: string }> | null;
}

interface NoteWithHighlights extends Note {
  highlightTitle?: string;
  highlightContent?: string;
}

const NoteList: React.FC<NoteListProps> = ({ notes, selectedNoteId, onSelectNote, onDeleteNote, searchResults }) => {
  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } else if (days === 1) {
      return '昨天';
    } else if (days < 7) {
      return `${days}天前`;
    } else {
      return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    }
  };

  const renderHighlightedText = (text?: string) => {
    if (!text) return null;
    const parts = text.split(/%%%HIGHLIGHT%%%|%%%ENDHIGHLIGHT%%%/);
    return parts.map((part, index) => {
      if (index % 2 === 1) {
        return (
          <span key={index} className='search-highlight font-medium'>
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const displayNotes: NoteWithHighlights[] = searchResults
    ? (searchResults
        .map((result) => {
          const note = notes.find((n) => n.id === result.id);
          return note ? { ...note, highlightTitle: result.highlightTitle, highlightContent: result.highlightContent } : null;
        })
        .filter(Boolean) as NoteWithHighlights[])
    : notes;

  return (
    <div className='overflow-auto flex-1'>
      {displayNotes.length === 0 ? (
        <div className='p-4 text-center text-gray-500 text-sm'>{searchResults ? '未找到匹配的笔记' : '暂无笔记'}</div>
      ) : (
        <div className='divide-y divide-gray-100'>
          {displayNotes.map((note) => (
            <div key={note.id} className={`group px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors ${selectedNoteId === note.id ? 'bg-primary-50 border-l-4 border-l-primary-500' : ''}`} onClick={() => onSelectNote(note)}>
              <div className='flex items-start justify-between gap-2'>
                <div className='flex-1 min-w-0'>
                  <h3 className='font-medium text-gray-800 truncate'>{note.highlightTitle ? renderHighlightedText(note.highlightTitle) : note.title}</h3>
                  <p className='text-sm text-gray-500 truncate mt-1'>{note.highlightContent ? renderHighlightedText(note.highlightContent) : note.content.substring(0, 60) || '暂无内容'}</p>
                  <p className='text-xs text-gray-400 mt-2'>{formatDate(note.updatedAt)}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm('确定要删除这篇笔记吗？')) {
                      onDeleteNote(note.id);
                    }
                  }}
                  className='opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-opacity'
                  title='删除笔记'
                >
                  <svg className='w-4 h-4' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16' />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NoteList;
