import React, { useState } from 'react';
import { Upload, X, Loader2, Image as ImageIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import imageCompression from 'browser-image-compression';

interface ImageUploadProps {
  imageUrls?: string[];
  onChange: (urls: string[]) => void;
  folder?: string;
  maxImages?: number;
}

export default function ImageUpload({ imageUrls = [], onChange, folder = 'attachments', maxImages = 5 }: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;

    if (imageUrls.length + files.length > maxImages) {
      alert(`You can only upload a maximum of ${maxImages} images.`);
      return;
    }

    setUploading(true);
    setProgress(10); // initial progress

    try {
      const compressionOptions = {
        maxSizeMB: 0.3,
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
        console.error('Image compression failed', err);
        filesToUpload = files;
      }
      
      setProgress(30);

      const uploadPromises = filesToUpload.map(async (file, index) => {
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}_${file.name.replace(/[^a-zA-Z0-9.-]/g, '')}`;
        const filePath = `${folder}/${fileName}`;
        
        const { error } = await supabase.storage.from('images').upload(filePath, file);
        if (error) {
          throw error;
        }
        
        setProgress(30 + Math.floor(70 * ((index + 1) / filesToUpload.length)));
        const { data } = supabase.storage.from('images').getPublicUrl(filePath);
        return data.publicUrl;
      });

      const newUrls = await Promise.all(uploadPromises);
      onChange([...imageUrls, ...newUrls]);
    } catch (error) {
      console.error("Total upload process failed:", error);
      alert('Upload failed! Please ensure you have run the provided Supabase SQL script to setup storage and RLS policies.');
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
      console.error('Error removing file:', err);
    }
  };

  return (
    <div className="space-y-3">
      {imageUrls.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {imageUrls.map((url, index) => (
            <div key={index} className="relative group rounded-md border border-slate-200 overflow-hidden bg-slate-50 w-24 h-24 flex-shrink-0">
              <img src={url} alt="Attachment" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => handleRemove(index)}
                className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow-sm"
              >
                <X size={12} />
              </button>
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
          <div className={`w-full py-4 px-4 border-2 border-dashed rounded-lg flex flex-col items-center justify-center transition-colors
            ${uploading ? 'border-blue-300 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:bg-slate-100'}`}
          >
            {uploading ? (
              <>
                <Loader2 size={24} className="text-blue-500 animate-spin mb-2" />
                <div className="w-full max-w-xs bg-slate-200 rounded-full h-1.5 mb-2">
                  <div className="bg-blue-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${progress}%` }}></div>
                </div>
                <span className="text-sm font-medium text-blue-600">Uploading... {Math.round(progress)}%</span>
              </>
            ) : (
              <>
                <Upload size={24} className="text-slate-400 mb-2" />
                <span className="text-sm font-medium text-slate-700">Click or drag images to upload</span>
                <span className="text-xs text-slate-500 mt-1">Up to {maxImages - imageUrls.length} more images</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
