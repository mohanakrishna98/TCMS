import React, { useState } from 'react';
import { Upload, X, Loader2, Image as ImageIcon, Eye, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import imageCompression from 'browser-image-compression';
import AttachmentViewerModal from './AttachmentViewerModal';

interface ImageUploadProps {
  imageUrls?: string[];
  onChange: (urls: string[]) => void;
  folder?: string;
  maxImages?: number;
  itemTitle?: string;
}

export default function ImageUpload({ 
  imageUrls = [], 
  onChange, 
  folder = 'attachments', 
  maxImages = 5,
  itemTitle = 'Attachment Preview'
}: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  // Helper to convert File to base64 data URL reliably
  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;

    if (imageUrls.length + files.length > maxImages) {
      alert(`You can only upload a maximum of ${maxImages} images.`);
      return;
    }

    setUploading(true);
    setProgress(15);

    try {
      const compressionOptions = {
        maxSizeMB: 0.25, // Compact size (~250KB max) for fast storage and rendering
        maxWidthOrHeight: 1200,
        useWebWorker: false,
      };

      let filesToUpload: File[] = files;
      try {
        filesToUpload = (await Promise.all(
          files.map((file: File) => Promise.race([
            imageCompression(file, compressionOptions) as Promise<File>,
            new Promise<File>((_, reject) => setTimeout(() => reject(new Error('Compression timeout')), 5000))
          ]))
        )) as File[];
      } catch (err) {
        console.warn('Image compression skipped/fallback', err);
        filesToUpload = files;
      }
      
      setProgress(40);

      // Attempt Supabase storage first; if bucket is unavailable or errors, fallback to high-quality compressed Base64 data URLs
      const uploadedUrls: string[] = [];

      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}_${file.name.replace(/[^a-zA-Z0-9.-]/g, '')}`;
        const filePath = `${folder}/${fileName}`;

        let finalUrl: string | null = null;
        try {
          const { error } = await supabase.storage.from('images').upload(filePath, file);
          if (!error) {
            const { data } = supabase.storage.from('images').getPublicUrl(filePath);
            if (data?.publicUrl) {
              finalUrl = data.publicUrl;
            }
          }
        } catch {
          // Supabase storage bucket error, continue to base64 fallback
        }

        // If storage bucket was not configured or rejected, store as compressed data URL
        if (!finalUrl) {
          finalUrl = await readFileAsDataUrl(file);
        }

        uploadedUrls.push(finalUrl);
        setProgress(40 + Math.floor(60 * ((i + 1) / filesToUpload.length)));
      }

      onChange([...imageUrls, ...uploadedUrls]);
    } catch (error) {
      console.error("Upload error:", error);
      alert('Unable to process file. Please try again.');
    } finally {
      setUploading(false);
      setProgress(0);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemove = async (indexToRemove: number) => {
    const urlToRemove = imageUrls[indexToRemove];
    onChange(imageUrls.filter((_, i) => i !== indexToRemove));
    
    try {
      if (urlToRemove && urlToRemove.includes('supabase.co/storage/v1/object/public/images/')) {
        const pathMatch = urlToRemove.match(/images\/(.+)$/);
        if (pathMatch && pathMatch[1]) {
           await supabase.storage.from('images').remove([pathMatch[1]]);
        }
      }
    } catch (err) {
      console.warn('Error removing file from storage:', err);
    }
  };

  const openViewer = (index: number) => {
    setSelectedImageIndex(index);
    setViewerOpen(true);
  };

  const downloadAttachment = async (url: string, index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const fileName = `attachment_${index + 1}${url.startsWith('data:image/jpeg') ? '.jpg' : url.startsWith('data:image/webp') ? '.webp' : '.png'}`;
      if (url.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        const res = await fetch(url);
        const blob = await res.blob();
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
    <div className="space-y-3">
      {imageUrls.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {imageUrls.map((url, index) => (
            <div 
              key={index} 
              className="relative group rounded-lg border border-slate-200 overflow-hidden bg-slate-50 w-24 h-24 flex-shrink-0 shadow-sm transition-all hover:border-blue-400"
            >
              {/* Click to open full image preview */}
              <button
                type="button"
                onClick={() => openViewer(index)}
                className="w-full h-full block focus:outline-none"
                title="Click to view attachment full size"
              >
                <img src={url} alt={`Attachment ${index + 1}`} className="w-full h-full object-cover" />
              </button>

              {/* Action buttons overlaid on hover */}
              <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-1.5 pointer-events-none">
                <div className="flex justify-between items-center w-full pointer-events-auto">
                  <span className="text-[10px] font-mono text-white/90 bg-black/40 px-1 py-0.5 rounded">
                    #{index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    className="p-1 bg-red-600 text-white rounded-full hover:bg-red-700 shadow-sm transition-colors"
                    title="Remove attachment"
                  >
                    <X size={11} />
                  </button>
                </div>

                <div className="flex items-center justify-center space-x-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => openViewer(index)}
                    className="p-1.5 bg-white/90 hover:bg-white text-slate-800 rounded-md shadow-sm transition-all text-xs flex items-center"
                    title="View full-size image"
                  >
                    <Eye size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => downloadAttachment(url, index, e)}
                    className="p-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md shadow-sm transition-all text-xs flex items-center"
                    title="Download file"
                  >
                    <Download size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {imageUrls.length < maxImages && (
        <div className="relative">
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileChange}
            disabled={uploading}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          />
          <div className={`w-full py-3.5 px-4 border-2 border-dashed rounded-lg flex flex-col items-center justify-center transition-colors
            ${uploading ? 'border-blue-300 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:bg-slate-100'}`}
          >
            {uploading ? (
              <>
                <Loader2 size={22} className="text-blue-500 animate-spin mb-1.5" />
                <div className="w-full max-w-xs bg-slate-200 rounded-full h-1.5 mb-1.5">
                  <div className="bg-blue-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${progress}%` }}></div>
                </div>
                <span className="text-xs font-medium text-blue-600">Uploading & processing... {Math.round(progress)}%</span>
              </>
            ) : (
              <>
                <Upload size={22} className="text-slate-400 mb-1" />
                <span className="text-xs font-medium text-slate-700">Click or drag images to upload</span>
                <span className="text-[11px] text-slate-500 mt-0.5">Up to {maxImages - imageUrls.length} more (PNG, JPG, WebP)</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Full Attachment Viewer Modal */}
      <AttachmentViewerModal
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        title={itemTitle}
        urls={imageUrls}
        initialIndex={selectedImageIndex}
      />
    </div>
  );
}
