import React from 'react';
import { Tag } from '@/types';

interface TagCloudProps {
  tags: Tag[];
  tagCounts: Map<string, number>;
  selectedTagId: string | null;
  onSelectTag: (tagId: string | null) => void;
}

const TagCloud: React.FC<TagCloudProps> = ({ tags, tagCounts, selectedTagId, onSelectTag }) => {
  const getTagSize = (count: number) => {
    if (count >= 10) return 'text-base font-medium';
    if (count >= 5) return 'text-sm font-medium';
    return 'text-sm';
  };

  return (
    <div className='border-b border-gray-200 p-4'>
      <h3 className='text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3'>标签</h3>

      {tags.length === 0 ? (
        <p className='text-sm text-gray-400'>暂无标签</p>
      ) : (
        <div className='flex flex-wrap gap-2'>
          <button onClick={() => onSelectTag(null)} className={`px-3 py-1 rounded-full text-sm transition-colors ${selectedTagId === null ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            全部
          </button>

          {tags.map((tag) => {
            const count = tagCounts.get(tag.id) || 0;
            return (
              <button key={tag.id} onClick={() => onSelectTag(tag.id)} className={`px-3 py-1 rounded-full transition-colors ${getTagSize(count)} ${selectedTagId === tag.id ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {tag.name}
                <span className='ml-1 opacity-70'>({count})</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TagCloud;
