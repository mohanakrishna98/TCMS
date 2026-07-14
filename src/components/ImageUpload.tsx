import React, { useState } from 'react';
import { Upload, X, Loader2, Image as ImageIcon } from 'lucide-react';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '../lib/firebase';
import imageCompression from 'browser-image-compression';

interface ImageUploadProps {
  imageUrls: string[];
  onChange: (urls: string[]) => void;
  folder: string;
}

export default function ImageUpload({ imageUrls = [], onChange, folder }: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [localPreviews, setLocalPreviews] = useState<{ id: string, url: string }[]>([]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    if (!storage) {
      alert('Firebase Storage is not enabled or properly configured for this project. Please enable it in the Firebase Console.');
      e.target.value = '';
      return;
    }

    const files = Array.from(fileList) as File[];
    
    // 1. Instantly show local previews
    const previews = files.map(f => ({ id: Math.random().toString(), url: URL.createObjectURL(f) }));
    setLocalPreviews(prev => [...prev, ...previews]);
    
    setUploading(true);
    setProgress(0);

    // 2. Compress images so they upload incredibly fast (< 2s)
    const compressionOptions = {
      maxSizeMB: 0.3,
      maxWidthOrHeight: 1200,
      useWebWorker: false,
    };

    let filesToUpload: File[] = files;
    try {
      // Add a timeout to compression just in case
      filesToUpload = await Promise.all(
        files.map(file => Promise.race([
          imageCompression(file, compressionOptions) as Promise<File>,
          new Promise<File>((_, reject) => setTimeout(() => reject(new Error('Compression timeout')), 5000))
        ]))
      );
    } catch (err) {
      console.error('Image compression failed or timed out', err);
      // Fallback to uncompressed files if compression fails/hangs
      filesToUpload = files;
    }

    let totalBytes = filesToUpload.reduce((acc, file) => acc + file.size, 0);
    let transferredBytes = new Array(filesToUpload.length).fill(0);

    const uploadPromises = filesToUpload.map((file, index) => {
      return new Promise<string>((resolve, reject) => {
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}_${file.name}`;
        const storageRef = ref(storage, `${folder}/${fileName}`);
        
        uploadBytes(storageRef, file).then(async (snapshot) => {
          transferredBytes[index] = file.size; // Mark as 100% for this file
          const totalTransferred = transferredBytes.reduce((acc, bytes) => acc + bytes, 0);
          setProgress((totalTransferred / totalBytes) * 100);
          
          const downloadURL = await getDownloadURL(snapshot.ref);
          resolve(downloadURL);
        }).catch((error) => {
          console.error('Upload failed for file:', file.name, error);
          reject(error);
        });
      });
    });

    try {
      const newUrls = await Promise.all(uploadPromises);
      onChange([...imageUrls, ...newUrls]);
    } catch (error) {
      console.error("Total upload process failed:", error);
      alert('Upload failed! Please ensure Firebase Storage is ENABLED in your Firebase Console (Build > Storage). Also check if your Storage Rules allow authenticated uploads.');
    } finally {
      // Clean up object URLs
      previews.forEach(p => URL.revokeObjectURL(p.url));
      setLocalPreviews(prev => prev.filter(p => !previews.includes(p)));
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemove = async (url: string) => {
    try {
      if (storage) {
        const decodedUrl = decodeURIComponent(url);
        const urlPath = decodedUrl.split('/o/')[1]?.split('?')[0];
        if (urlPath) {
          const fileRef = ref(storage, urlPath);
          await deleteObject(fileRef);
        }
      }
    } catch (e) {
      console.error("Could not delete from storage:", e);
    }
    
    onChange(imageUrls.filter(u => u !== url));
  };

  return (
    <div className="space-y-4">
      {(imageUrls.length > 0 || localPreviews.length > 0) && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {imageUrls.map((url, index) => (
            <div key={index} className="relative group rounded-md overflow-hidden border border-slate-200">
              <a href={url} target="_blank" rel="noreferrer">
                <img src={url} alt={`Attachment ${index + 1}`} className="w-full h-32 object-cover" />
              </a>
              <button
                type="button"
                onClick={() => handleRemove(url)}
                className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                title="Remove image"
              >
                <X size={14} />
              </button>
            </div>
          ))}
          {localPreviews.map((preview) => (
            <div key={preview.id} className="relative rounded-md overflow-hidden border border-slate-200 opacity-60">
              <img src={preview.url} alt="Uploading..." className="w-full h-32 object-cover" />
              <div className="absolute inset-0 flex items-center justify-center">
                 <Loader2 className="animate-spin text-white shadow-sm" size={32} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="flex items-center justify-center w-full px-4 py-4 border-2 border-slate-300 border-dashed rounded-md cursor-pointer hover:bg-slate-50 transition-colors">
          <div className="flex flex-col items-center space-y-2 text-slate-500">
            {uploading ? (
              <>
                <Loader2 size={24} className="animate-spin text-blue-500" />
                <span className="text-sm font-medium">Uploading... {Math.round(progress)}%</span>
              </>
            ) : (
              <>
                <Upload size={24} className="text-slate-400" />
                <span className="text-sm font-medium">Click to attach images</span>
                <span className="text-xs text-slate-400">PNG, JPG up to 10MB</span>
              </>
            )}
          </div>
          <input 
            type="file" 
            className="hidden" 
            accept="image/*"
            multiple
            onChange={handleFileChange} 
            disabled={uploading}
          />
        </label>
      </div>
    </div>
  );
}
