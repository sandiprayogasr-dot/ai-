import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2, Download, FileAudio } from 'lucide-react';
import { getMediaUrl } from '../lib/mediaStorage';

interface AudioPlayerCardProps {
  mediaId?: string;
  url?: string;
  name?: string;
  duration?: number;
  size?: number;
  isUser?: boolean;
}

export default function AudioPlayerCard({
  mediaId,
  url,
  name = 'Audio Memo',
  duration,
  size,
  isUser = false,
}: AudioPlayerCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(duration || 0);
  const [activeUrl, setActiveUrl] = useState<string | null>(url || null);
  const [loadingMedia, setLoadingMedia] = useState(!url && Boolean(mediaId));
  const audioRef = useRef<HTMLAudioElement | null>(null);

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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setAudioDuration(audio.duration);
      }
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [activeUrl]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch((e) => console.error('Play failed:', e));
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value);
    setCurrentTime(newTime);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || !isFinite(secs) || secs < 0) return '00:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={`my-1.5 p-3 rounded-2xl border transition-all select-none max-w-sm w-full ${
        isUser
          ? 'bg-accent text-bg border-accent/20 shadow-sm'
          : 'bg-surface border-text-secondary/15 text-text-main shadow-sm'
      }`}
    >
      {activeUrl && <audio ref={audioRef} src={activeUrl} preload="metadata" />}

      <div className="flex items-center justify-between gap-2.5 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isUser
                ? 'bg-bg/15 text-bg'
                : 'bg-panel text-accent border border-text-secondary/15'
            }`}
          >
            {activeUrl ? <Volume2 size={15} /> : <FileAudio size={15} />}
          </div>
          <div className="min-w-0 text-left">
            <p className="text-xs font-semibold truncate tracking-tight">{name}</p>
            <p className={`text-[10px] font-mono ${isUser ? 'text-bg/75' : 'text-text-secondary'}`}>
              {size ? `${(size / 1024).toFixed(0)} KB · ` : ''}
              {activeUrl
                ? `${formatTime(currentTime)} / ${formatTime(audioDuration)}`
                : loadingMedia
                ? 'Memuat audio...'
                : 'Audio tersimpan lokal di perangkat asal'}
            </p>
          </div>
        </div>

        {activeUrl && (
          <a
            href={activeUrl}
            download={name || 'nexus_audio.webm'}
            className={`p-1.5 rounded-lg transition-colors shrink-0 ${
              isUser
                ? 'text-bg/75 hover:text-bg hover:bg-bg/15'
                : 'text-text-secondary hover:text-text-main hover:bg-panel'
            }`}
            title="Unduh Audio"
          >
            <Download size={14} />
          </a>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          disabled={!activeUrl}
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
            isUser
              ? 'bg-bg text-accent hover:opacity-90'
              : 'bg-accent text-bg hover:opacity-90'
          }`}
          title={isPlaying ? 'Jeda' : 'Putar'}
        >
          {isPlaying ? (
            <Pause size={13} className="fill-current" />
          ) : (
            <Play size={13} className="fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 flex flex-col justify-center gap-1.5 min-w-0">
          <input
            type="range"
            min={0}
            max={audioDuration || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            disabled={!activeUrl}
            className={`w-full h-1 rounded-lg appearance-none cursor-pointer disabled:cursor-not-allowed ${
              isUser ? 'bg-bg/25 accent-bg' : 'bg-text-secondary/20 accent-accent'
            }`}
          />
          <div className="flex items-center justify-between gap-0.5 h-2.5 px-0.5">
            {[4, 8, 10, 6, 12, 9, 5, 11, 7, 12, 9, 6, 11, 8, 5, 10, 12, 7].map((h, i) => {
              const progressRatio = audioDuration > 0 ? currentTime / audioDuration : 0;
              const isPast = progressRatio * 18 > i;
              return (
                <div
                  key={i}
                  style={{
                    height: isPlaying
                      ? `${Math.max(3, (h * Math.sin(currentTime * 5 + i) + h) / 1.6)}px`
                      : `${Math.max(3, h / 2)}px`,
                  }}
                  className={`w-0.5 rounded-full transition-all duration-100 ${
                    isUser
                      ? isPast || isPlaying
                        ? 'bg-bg'
                        : 'bg-bg/35'
                      : isPast || isPlaying
                      ? 'bg-accent'
                      : 'bg-text-secondary/30'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
