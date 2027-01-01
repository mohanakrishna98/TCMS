import React from 'react';
import { useImageLinks } from '../lib/images';
import { X, Download, ExternalLink, Image as ImageIcon } from 'lucide-react';

interface AttachmentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  urls: string[];
  initialIndex?: number;
}

export default function AttachmentViewerModal({
  isOpen,
  onClose,
  title,
  urls: images,
  initialIndex = 0
}: AttachmentViewerModalProps) {
  const urls = useImageLinks(images, isOpen);
  const [currentIndex, setCurrentIndex] = React.useState(initialIndex);

  React.useEffect(() => {
    if (isOpen) {
      setCurrentIndex(Math.min(Math.max(0, initialIndex), Math.max(0, urls.length - 1)));
    }
  }, [isOpen, initialIndex, urls.length]);

  if (!isOpen || urls.length === 0) return null;

  const currentUrl = urls[currentIndex] ?? urls[0];

  const handleDownload = async (url: string, index: number) => {
    try {
      const fileName = `attachment_${index + 1}${url.startsWith('data:image/jpeg') ? '.jpg' : url.startsWith('data:image/png') ? '.png' : url.startsWith('data:image/webp') ? '.webp' : '.png'}`;
      if (url.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        const response = await fetch(url);
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
      }
    } catch {
      window.open(url, '_blank');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <ImageIcon size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate max-w-md" title={title}>
                {title}
              </h3>
              <p className="text-xs text-slate-400">
                Attachment {currentIndex + 1} of {urls.length}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => handleDownload(currentUrl, currentIndex)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded-lg flex items-center space-x-1.5 transition-colors shadow-sm"
              title="Download image"
            >
              <Download size={14} />
              <span>Download</span>
            </button>
            <a
              href={currentUrl || undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              title="Open full size in new tab"
            >
              <ExternalLink size={16} />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors ml-1"
              title="Close viewer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Image Preview Body */}
        <div className="flex-1 bg-slate-950 flex items-center justify-center p-4 overflow-hidden min-h-[320px] max-h-[65vh]">
          <img
            src={currentUrl || undefined}
            alt={`Attachment ${currentIndex + 1}`}
            className="max-h-full max-w-full object-contain rounded-md shadow-lg select-none"
          />
        </div>

        {/* Thumbnail Selector (if multiple images) */}
        {urls.length > 1 && (
          <div className="px-5 py-3 bg-slate-950/90 border-t border-slate-800 flex items-center space-x-2.5 overflow-x-auto">
            {urls.map((url, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`relative w-14 h-14 rounded-lg overflow-hidden border-2 flex-shrink-0 transition-all ${
                  idx === currentIndex
                    ? 'border-blue-500 ring-2 ring-blue-500/30 scale-105'
                    : 'border-slate-700 opacity-60 hover:opacity-100 hover:border-slate-500'
                }`}
              >
                <img src={url || undefined} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                <span className="absolute bottom-0.5 right-0.5 bg-black/70 text-[9px] font-mono text-white px-1 rounded">
                  {idx + 1}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
