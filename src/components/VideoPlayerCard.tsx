import React, { useState, useRef, useEffect } from 'react';
import { Play, Maximize2, Download, Film, Volume2, VolumeX } from 'lucide-react';
import { getMediaUrl } from '../lib/mediaStorage';

interface VideoPlayerCardProps {
  mediaId?: string;
  url?: string;
  name?: string;
  size?: number;
  isUser?: boolean;
}

export default function VideoPlayerCard({
  mediaId,
  url,
  name = 'Video File',
  size,
  isUser = false,
}: VideoPlayerCardProps) {
  const [activeUrl, setActiveUrl] = useState<string | null>(url || null);
  const [loadingMedia, setLoadingMedia] = useState(!url && Boolean(mediaId));
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (url) {
      setActiveUrl(url);
      setLoadingMedia(false);
      return;
    }
    if (mediaId) {
      setActiveUrl(null);
      setLoadingMedia(true);
      getMediaUrl(mediaId)
        .then((resolvedUrl) => {
          if (isMounted) {
            if (resolvedUrl) setActiveUrl(resolvedUrl);
            setLoadingMedia(false);
          }
        })
        .catch(() => {
          if (isMounted) setLoadingMedia(false);
        });
    } else {
      setActiveUrl(null);
      setLoadingMedia(false);
    }
    return () => {
      isMounted = false;
    };
  }, [mediaId, url]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
    } else {
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch((e) => console.error('Play error:', e));
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const handleFullscreen = () => {
    if (videoRef.current?.requestFullscreen) {
      videoRef.current.requestFullscreen();
    }
  };

  return (
    <div
      className={`my-1.5 rounded-2xl overflow-hidden border transition-all max-w-md w-full select-none shadow-sm ${
        isUser ? 'bg-surface border-accent/25 text-text-main' : 'bg-surface border-text-secondary/15 text-text-main'
      }`}
    >
      <div className="relative aspect-video bg-zinc-950 flex items-center justify-center overflow-hidden group">
        {activeUrl ? (
          <video
            ref={videoRef}
            src={activeUrl}
            className="w-full h-full object-contain cursor-pointer"
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            playsInline
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-zinc-400 gap-2 px-4 text-center">
            <Film size={26} />
            <span className="text-[11px] font-mono tracking-wide">
              {loadingMedia ? 'Memuat video...' : 'Pratinjau video tersimpan lokal di perangkat asal'}
            </span>
          </div>
        )}

        {activeUrl && !isPlaying && (
          <button
            type="button"
            onClick={togglePlay}
            className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-black/65 backdrop-blur-sm border border-white/20 text-white flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-all shadow-lg"
            title="Putar Video"
          >
            <Play size={18} className="fill-current ml-0.5" />
          </button>
        )}

        {activeUrl && (
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity bg-black/75 backdrop-blur-sm px-2 py-1 rounded-xl border border-white/15">
            <button
              type="button"
              onClick={toggleMute}
              className="p-1 hover:text-white text-white/80 transition-colors cursor-pointer"
              title={isMuted ? 'Aktifkan Suara' : 'Bisukan'}
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              className="p-1 hover:text-white text-white/80 transition-colors cursor-pointer"
              title="Layar Penuh"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="px-3.5 py-2.5 flex items-center justify-between text-left border-t border-text-secondary/10 bg-panel">
        <div className="flex items-center gap-2.5 min-w-0">
          <Film size={14} className="shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate leading-tight text-text-main">{name}</p>
            {size ? (
              <p className="text-[10px] font-mono text-text-secondary leading-none mt-1">
                {(size / (1024 * 1024)).toFixed(1)} MB
              </p>
            ) : null}
          </div>
        </div>

        {activeUrl && (
          <a
            href={activeUrl}
            download={name || 'nexus_video.mp4'}
            className="p-1.5 text-text-secondary hover:text-text-main hover:bg-surface rounded-lg transition-colors shrink-0"
            title="Unduh Video"
          >
            <Download size={14} />
          </a>
        )}
      </div>
    </div>
  );
}
