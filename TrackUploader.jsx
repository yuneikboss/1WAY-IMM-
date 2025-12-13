// TrackUploader.jsx - React Component for Music Upload
import React, { useState, useCallback } from 'react';

/**
 * TrackUploader Component
 * Handles file selection, validation, and direct upload to R2
 */
function TrackUploader({ artistId, onUploadComplete, onError }) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  
  const validateFile = (file) => {
    const validTypes = ['audio/mpeg', 'audio/wav', 'audio/mp3', 'audio/flac'];
    const maxSize = 100 * 1024 * 1024; // 100MB
    
    if (!validTypes.includes(file.type)) {
      throw new Error('Please upload an MP3, WAV, or FLAC file');
    }
    
    if (file.size > maxSize) {
      throw new Error('File size must be less than 100MB');
    }
    
    return true;
  };
  
  const handleUpload = useCallback(async (file) => {
    try {
      validateFile(file);
      setUploading(true);
      setProgress(0);
      
      // Step 1: Get presigned URL from backend
      const response = await fetch('/api/upload/get-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          artistId
        })
      });
      
      if (!response.ok) throw new Error('Failed to get upload URL');
      
      const { uploadUrl, key } = await response.json();
      
      // Step 2: Upload directly to R2
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            setProgress(Math.round((e.loaded / e.total) * 100));
          }
        });
        
        xhr.addEventListener('load', () => {
          if (xhr.status === 200) resolve();
          else reject(new Error('Upload failed'));
        });
        
        xhr.addEventListener('error', () => reject(new Error('Upload failed')));
        
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader('Content-Type', file.type);
        xhr.send(file);
      });
      
      setProgress(100);
      onUploadComplete?.({ key, fileName: file.name, fileType: file.type });
      
    } catch (error) {
      onError?.(error.message);
    } finally {
      setUploading(false);
    }
  }, [artistId, onUploadComplete, onError]);
  
  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragActive(false);
    
    const file = e.dataTransfer.files[0];
    if (file) handleUpload(file);
  }, [handleUpload]);
  
  const handleDragOver = (e) => {
    e.preventDefault();
    setDragActive(true);
  };
  
  const handleDragLeave = () => setDragActive(false);
  
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) handleUpload(file);
  };
  
  return (
    <div 
      className={`track-uploader ${dragActive ? 'drag-active' : ''}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      style={{
        border: `2px dashed ${dragActive ? '#4CAF50' : '#ccc'}`,
        borderRadius: '12px',
        padding: '40px',
        textAlign: 'center',
        backgroundColor: dragActive ? '#f0fff0' : '#fafafa',
        transition: 'all 0.3s ease'
      }}
    >
      {uploading ? (
        <div className="upload-progress">
          <div 
            style={{
              width: '100%',
              height: '8px',
              backgroundColor: '#e0e0e0',
              borderRadius: '4px',
              overflow: 'hidden'
            }}
          >
            <div 
              style={{
                width: `${progress}%`,
                height: '100%',
                backgroundColor: '#4CAF50',
                transition: 'width 0.3s ease'
              }}
            />
          </div>
          <p style={{ marginTop: '10px', color: '#666' }}>
            Uploading... {progress}%
          </p>
        </div>
      ) : (
        <>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎵</div>
          <p style={{ margin: '0 0 16px', color: '#666' }}>
            Drag & drop your track here, or
          </p>
          <label 
            style={{
              display: 'inline-block',
              padding: '12px 24px',
              backgroundColor: '#4CAF50',
              color: 'white',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: 'bold'
            }}
          >
            Browse Files
            <input
              type="file"
              accept=".mp3,.wav,.flac"
              onChange={handleFileSelect}
              style={{ display: 'none' }}
            />
          </label>
          <p style={{ margin: '16px 0 0', fontSize: '12px', color: '#999' }}>
            Supports MP3, WAV, FLAC (max 100MB)
          </p>
        </>
      )}
    </div>
  );
}

export default TrackUploader;
