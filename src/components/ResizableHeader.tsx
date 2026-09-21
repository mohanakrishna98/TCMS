import React from 'react';

interface ResizableHeaderProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  columnId: string;
  width: number;
  setWidth: (id: string, newWidth: number) => void;
  minWidth?: number;
  children?: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLTableCellElement>) => void;
}

export default function ResizableHeader({ 
  columnId, 
  width, 
  setWidth, 
  minWidth = 50, 
  children, 
  className = '', 
  ...props 
}: ResizableHeaderProps) {
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = width;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.max(minWidth, startWidth + (moveEvent.pageX - startX));
      setWidth(columnId, newWidth);
    };

    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  return (
    <th 
      {...props}
      className={`relative px-2 py-3 text-center text-xs font-semibold text-slate-500 uppercase group ${className}`} 
      style={{ width, minWidth: width, maxWidth: width }}
    >
      <div className="w-full overflow-hidden text-ellipsis whitespace-nowrap">
        {children}
      </div>
      <div
        onMouseDown={startResize}
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize bg-blue-400 opacity-0 group-hover:opacity-100 transition-opacity z-20"
        title="Drag to resize"
      />
    </th>
  );
}
