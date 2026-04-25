import React from 'react';
import { Backlink } from '@/types';

interface BacklinkPanelProps {
  backlinks: Backlink[];
  onNoteClick: (noteId: string) => void;
}

const BacklinkPanel: React.FC<BacklinkPanelProps> = ({ backlinks, onNoteClick }) => {
  return (
    <div className='border-t border-gray-200 p-4'>
      <h3 className='text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3'>反向链接 ({backlinks.length})</h3>

      {backlinks.length === 0 ? (
        <p className='text-sm text-gray-400'>暂无其他笔记引用此笔记</p>
      ) : (
        <div className='space-y-2'>
          {backlinks.map((backlink, index) => (
            <div key={`${backlink.noteId}-${index}`} className='p-2 rounded hover:bg-gray-50 cursor-pointer group' onClick={() => onNoteClick(backlink.noteId)}>
              <div className='font-medium text-sm text-gray-700 group-hover:text-primary-600'>{backlink.noteTitle}</div>
              <div className='text-xs text-gray-500 mt-1 truncate'>{backlink.snippet}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default BacklinkPanel;
