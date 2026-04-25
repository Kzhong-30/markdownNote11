import React, { useState, useCallback, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Note, Tag } from '@/types';
import { tagService } from '@/utils/db';
import { tauriService } from '@/utils/tauri';

interface NoteEditorProps {
  note: Note | null;
  onNoteUpdate: (note: Note) => void;
  onNoteTitleChange: (noteId: string, newTitle: string) => void;
  onWikiLinkClick: (title: string) => void;
  allNoteTitles: string[];
}

interface WikiLink {
  index: number;
  title: string;
  exists: boolean;
}

const NoteEditor: React.FC<NoteEditorProps> = ({ note, onNoteUpdate, onNoteTitleChange, onWikiLinkClick, allNoteTitles }) => {
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const [noteTags, setNoteTags] = useState<Tag[]>([]);
  const [newTagName, setNewTagName] = useState('');
  const [saveTimer, setSaveTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [dropZoneActive, setDropZoneActive] = useState(false);

  useEffect(() => {
    if (note) {
      setContent(note.content);
      setTitle(note.title);
      loadTags();
    } else {
      setContent('');
      setTitle('');
      setNoteTags([]);
    }
  }, [note]);

  const loadTags = async () => {
    if (!note) return;
    try {
      const tags = await tagService.getTagsForNote(note.id);
      setNoteTags(tags);
    } catch (error) {
      console.error('Failed to load tags:', error);
    }
  };

  const saveContent = useCallback(
    async (newContent: string) => {
      if (!note) return;

      if (saveTimer) {
        clearTimeout(saveTimer);
      }

      const timer = setTimeout(async () => {
        try {
          const updatedNote = await tauriService.updateNote(note.id, undefined, newContent);
          if (updatedNote) {
            onNoteUpdate({
              id: updatedNote.id,
              title: updatedNote.title,
              content: updatedNote.content,
              createdAt: updatedNote.created_at,
              updatedAt: updatedNote.updated_at,
            });
          }
        } catch (error) {
          console.error('Failed to save content:', error);
        }
      }, 300);

      setSaveTimer(timer);
    },
    [note, saveTimer, onNoteUpdate],
  );

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    setContent(newContent);
    saveContent(newContent);
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTitle(e.target.value);
  };

  const handleTitleBlur = async () => {
    if (note && title.trim() && title !== note.title) {
      try {
        const updatedNote = await tauriService.updateNote(note.id, title.trim(), undefined);
        if (updatedNote) {
          onNoteTitleChange(note.id, title.trim());
          onNoteUpdate({
            id: updatedNote.id,
            title: updatedNote.title,
            content: updatedNote.content,
            createdAt: updatedNote.created_at,
            updatedAt: updatedNote.updated_at,
          });
        }
      } catch (error) {
        console.error('Failed to update title:', error);
      }
    } else if (note && !title.trim()) {
      setTitle(note.title);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
    if (e.key === 'Escape') {
      if (note) {
        setTitle(note.title);
      }
      e.currentTarget.blur();
    }
  };

  const handleAddTag = async () => {
    if (!note || !newTagName.trim()) return;
    try {
      const tag = await tagService.create(newTagName.trim());
      await tagService.addTagToNote(note.id, tag.id);
      await loadTags();
      setNewTagName('');
    } catch (error) {
      console.error('Failed to add tag:', error);
    }
  };

  const handleRemoveTag = async (tagId: string) => {
    if (!note) return;
    try {
      await tagService.removeTagFromNote(note.id, tagId);
      await loadTags();
    } catch (error) {
      console.error('Failed to remove tag:', error);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDropZoneActive(true);
  };

  const handleDragLeave = () => {
    setDropZoneActive(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropZoneActive(false);

    if (!note) return;

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) {
          alert('仅支持图片格式');
          continue;
        }

        try {
          const arrayBuffer = await file.arrayBuffer();
          const fileData = Array.from(new Uint8Array(arrayBuffer));

          const savedPath = await tauriService.saveAttachmentFile(note.id, file.name, fileData, file.type);

          const imageMarkdown = `![${file.name}](${savedPath})`;

          if (editorRef.current) {
            const start = editorRef.current.selectionStart;
            const end = editorRef.current.selectionEnd;
            const newContent = content.substring(0, start) + imageMarkdown + content.substring(end);
            setContent(newContent);
            saveContent(newContent);

            setTimeout(() => {
              if (editorRef.current) {
                editorRef.current.focus();
                editorRef.current.setSelectionRange(start + imageMarkdown.length, start + imageMarkdown.length);
              }
            }, 0);
          }
        } catch (error) {
          console.error('Failed to save attachment:', error);
          alert('图片保存失败');
        }
      }
    }
  };

  const processWikiLinks = useCallback(
    (text: string): { processed: string; wikiLinks: WikiLink[] } => {
      const wikiLinks: WikiLink[] = [];
      const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
      let match;
      let index = 0;
      let processed = text;

      while ((match = wikiLinkRegex.exec(text)) !== null) {
        const linkTitle = match[1];
        const exists = allNoteTitles.some((t) => t.toLowerCase() === linkTitle.toLowerCase());
        wikiLinks.push({ index, title: linkTitle, exists });

        const placeholder = `\u0000WIKI_LINK_${index}\u0000`;
        processed = processed.replace(match[0], placeholder);
        index++;
      }

      return { processed, wikiLinks };
    },
    [allNoteTitles],
  );

  const renderContent = useCallback(() => {
    const { processed, wikiLinks } = processWikiLinks(content);

    if (wikiLinks.length === 0) {
      return (
        <ReactMarkdown remarkPlugins={[remarkGfm]} className='prose max-w-none p-6 min-h-full'>
          {processed}
        </ReactMarkdown>
      );
    }

    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    const regex = /\u0000WIKI_LINK_(\d+)\u0000/g;

    let match;
    let partKey = 0;

    while ((match = regex.exec(processed)) !== null) {
      const placeholderIndex = parseInt(match[1], 10);
      const wikiLink = wikiLinks.find((wl) => wl.index === placeholderIndex);

      if (match.index > lastIndex) {
        const textPart = processed.slice(lastIndex, match.index);
        parts.push(
          <ReactMarkdown key={`text-${partKey++}`} remarkPlugins={[remarkGfm]} className='prose max-w-none inline'>
            {textPart}
          </ReactMarkdown>,
        );
      }

      if (wikiLink) {
        parts.push(
          <span key={`wiki-${partKey++}`} className={wikiLink.exists ? 'wikilink' : 'wikilink-missing'} onClick={() => onWikiLinkClick(wikiLink.title)}>
            {wikiLink.title}
          </span>,
        );
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < processed.length) {
      const textPart = processed.slice(lastIndex);
      parts.push(
        <ReactMarkdown key={`text-${partKey++}`} remarkPlugins={[remarkGfm]} className='prose max-w-none inline'>
          {textPart}
        </ReactMarkdown>,
      );
    }

    return <div className='prose max-w-none p-6 min-h-full'>{parts}</div>;
  }, [content, processWikiLinks, onWikiLinkClick]);

  if (!note) {
    return (
      <div className='flex-1 flex items-center justify-center bg-gray-50'>
        <div className='text-center text-gray-500'>
          <svg className='w-16 h-16 mx-auto mb-4 opacity-50' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
            <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={1.5} d='M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' />
          </svg>
          <p className='text-lg font-medium'>选择或创建一篇笔记</p>
          <p className='text-sm mt-2'>点击左侧「新建笔记」按钮开始</p>
        </div>
      </div>
    );
  }

  return (
    <div className='flex-1 flex flex-col bg-white'>
      <div className='border-b border-gray-200 px-6 py-4'>
        <input type='text' value={title} onChange={handleTitleChange} onBlur={handleTitleBlur} onKeyDown={handleTitleKeyDown} className='w-full text-2xl font-semibold text-gray-800 border-none outline-none bg-transparent placeholder-gray-400' placeholder='笔记标题' />

        <div className='mt-3 flex flex-wrap items-center gap-2'>
          {noteTags.map((tag) => (
            <span key={tag.id} className='inline-flex items-center gap-1 px-3 py-1 bg-primary-100 text-primary-700 rounded-full text-sm'>
              {tag.name}
              <button onClick={() => handleRemoveTag(tag.id)} className='hover:text-primary-900 ml-1'>
                ×
              </button>
            </span>
          ))}

          <div className='flex items-center gap-1'>
            <input
              type='text'
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter') await handleAddTag();
              }}
              placeholder='添加标签...'
              className='text-sm border border-gray-200 rounded px-2 py-1 w-32 focus:outline-none focus:border-primary-400'
            />
            <button onClick={handleAddTag} className='text-sm text-primary-600 hover:text-primary-700 px-2 py-1'>
              添加
            </button>
          </div>
        </div>
      </div>

      <div className={`flex-1 flex overflow-hidden relative ${dropZoneActive ? 'border-4 border-dashed border-primary-400 bg-primary-50' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
        <div className='w-1/2 border-r border-gray-200 flex flex-col'>
          <div className='bg-gray-50 px-4 py-2 border-b border-gray-200 text-sm font-medium text-gray-600'>Markdown</div>
          <textarea
            ref={editorRef}
            value={content}
            onChange={handleContentChange}
            className='flex-1 p-4 resize-none outline-none font-mono text-sm leading-relaxed text-gray-800'
            placeholder='开始编写笔记内容...\n\n支持以下语法：\n**粗体** *斜体* ~~删除线~~\n# 标题\n- 列表项\n[链接](url)\n![图片](path)\n[[其他笔记标题]]'
          />
        </div>

        <div className='w-1/2 flex flex-col'>
          <div className='bg-gray-50 px-4 py-2 border-b border-gray-200 text-sm font-medium text-gray-600'>预览</div>
          <div className='flex-1 overflow-auto'>
            {content ? (
              renderContent()
            ) : (
              <div className='p-6 text-gray-400'>
                <p>在此处预览笔记内容</p>
              </div>
            )}
          </div>
        </div>

        {dropZoneActive && (
          <div className='absolute inset-0 bg-primary-50 bg-opacity-90 flex items-center justify-center z-10'>
            <div className='text-center'>
              <svg className='w-16 h-16 mx-auto mb-4 text-primary-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12' />
              </svg>
              <p className='text-xl font-medium text-primary-700'>释放以上传图片</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default NoteEditor;
