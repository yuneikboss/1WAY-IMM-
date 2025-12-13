// musicService.js - Upload & Stream Music with R2
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import R2, { BUCKET_NAME } from './r2Client.js';
import fs from 'fs';
import path from 'path';

/**
 * Upload a music track to R2
 * @param {string} filePath - Local path to the audio file
 * @param {string} artistId - Artist identifier
 * @param {string} trackName - Name of the track
 * @returns {Promise<{success: boolean, key: string}>}
 */
export async function uploadTrack(filePath, artistId, trackName) {
  const fileExtension = path.extname(filePath);
  const key = `artists/${artistId}/tracks/${Date.now()}-${trackName}${fileExtension}`;
  
  const fileBuffer = fs.readFileSync(filePath);
  
  const contentTypes = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.flac': 'audio/flac',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg'
  };
  
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: fileBuffer,
    ContentType: contentTypes[fileExtension] || 'application/octet-stream',
    Metadata: {
      'artist-id': artistId,
      'track-name': trackName,
      'uploaded-at': new Date().toISOString(),
    },
  });
  
  await R2.send(command);
  console.log(`Uploaded: ${key}`);
  
  return { success: true, key };
}

/**
 * Generate a signed URL for secure streaming
 * @param {string} trackKey - R2 object key
 * @param {number} expiresIn - URL expiration in seconds (default: 1 hour)
 * @returns {Promise<string>} - Signed URL
 */
export async function getStreamUrl(trackKey, expiresIn = 3600) {
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: trackKey,
  });
  
  return await getSignedUrl(R2, command, { expiresIn });
}

/**
 * Generate a signed URL for uploading (for direct browser uploads)
 * @param {string} key - Desired object key
 * @param {string} contentType - MIME type of the file
 * @param {number} expiresIn - URL expiration in seconds
 * @returns {Promise<string>} - Signed upload URL
 */
export async function getUploadUrl(key, contentType, expiresIn = 3600) {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    ContentType: contentType,
  });
  
  return await getSignedUrl(R2, command, { expiresIn });
}

/**
 * List all tracks for an artist
 * @param {string} artistId - Artist identifier
 * @returns {Promise<Array>} - List of track objects
 */
export async function listArtistTracks(artistId) {
  const command = new ListObjectsV2Command({
    Bucket: BUCKET_NAME,
    Prefix: `artists/${artistId}/tracks/`,
  });
  
  const response = await R2.send(command);
  return response.Contents || [];
}

/**
 * Delete a track
 * @param {string} trackKey - R2 object key
 */
export async function deleteTrack(trackKey) {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: trackKey,
  });
  
  await R2.send(command);
  console.log(`Deleted: ${trackKey}`);
}

// Example Express.js API routes
export function setupMusicRoutes(app, db) {
  // Get stream URL for a track
  app.get('/api/stream/:trackId', async (req, res) => {
    try {
      const track = await db.tracks.findById(req.params.trackId);
      if (!track) {
        return res.status(404).json({ error: 'Track not found' });
      }
      
      const streamUrl = await getStreamUrl(track.r2Key, 3600);
      
      res.json({
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        streamUrl,
        expiresIn: 3600
      });
    } catch (error) {
      console.error('Stream error:', error);
      res.status(500).json({ error: 'Failed to generate stream URL' });
    }
  });
  
  // Get upload URL for direct browser upload
  app.post('/api/upload/get-url', async (req, res) => {
    try {
      const { fileName, fileType, artistId } = req.body;
      const key = `artists/${artistId}/tracks/${Date.now()}-${fileName}`;
      
      const uploadUrl = await getUploadUrl(key, fileType, 3600);
      
      res.json({ uploadUrl, key });
    } catch (error) {
      console.error('Upload URL error:', error);
      res.status(500).json({ error: 'Failed to generate upload URL' });
    }
  });
}
