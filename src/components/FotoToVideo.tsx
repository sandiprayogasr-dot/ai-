import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  Upload,
  Sparkles,
  Play,
  Pause,
  Download,
  RotateCcw,
  Sliders,
  Film,
  Image as ImageIcon,
  Trash2,
  X,
  Check,
  Flame,
  CloudRain,
  Compass,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { saveMediaItem, getMediaUrl } from '../lib/mediaStorage';
import { getApiCandidates, isHtmlResponse } from '../lib/api';

interface GenerationHistory {
  id: string;
  imageUrl: string;
  imageName: string;
  videoMediaId?: string;
  prompt: string;
  preset: string;
  presetLabel: string;
  duration: number;
  intensity: number;
  timestamp: string;
}

interface FotoToVideoProps {
  onBack: () => void;
  theme: string;
  initialImage?: string | null;
  initialPrompt?: string;
  initialImageName?: string;
}

const PRESETS = [
  { id: 'cinema-zoom', label: 'Cinema Zoom (Push-In)', description: 'Gerakan kamera zoom maju lambat nan dramatis ala film bioskop.', icon: Compass },
  { id: 'drone-pan', label: 'Epic Drone Pan (Lateral)', description: 'Pergeseran horizontal sinematik meniru kamera drone.', icon: Compass },
  { id: 'fluid-ripples', label: 'Fluid Ocean Ripples', description: 'Efek riak gelombang air dinamis pada permukaan visual.', icon: Flame },
  { id: 'spark-embers', label: 'Glowing Neon Embers', description: 'Partikel api pijar berterbangan di sekeliling subjek gambar.', icon: Sparkles },
  { id: 'cyberpunk-rain', label: 'Cyberpunk Neon Rain', description: 'Overlay butiran hujan neon fiksi futuristik yang lembut.', icon: CloudRain },
  { id: 'matrix-glitch', label: 'Matrix Code Glitch', description: 'Gaya visual distorsi digital dengan aksen garis pindai sci-fi.', icon: Zap },
  { id: '3d-orbit', label: 'Parallax Orbit Illusion', description: 'Rotasi melingkar halus menghasilkan ilusi dimensi 3D.', icon: Compass },
];

export default function FotoToVideo({
  onBack,
  initialImage = null,
  initialPrompt = '',
  initialImageName = '',
}: FotoToVideoProps) {
  const [videoMode, setVideoMode] = useState<'foto-to-video' | 'teks-to-video'>('foto-to-video');
  const [image, setImage] = useState<string | null>(initialImage);
  const [imageName, setImageName] = useState<string>(initialImageName);
  const [prompt, setPrompt] = useState<string>(initialPrompt);
  const [enhancingPrompt, setEnhancingPrompt] = useState<boolean>(false);
  const [selectedPreset, setSelectedPreset] = useState<string>('cinema-zoom');
  const [motionIntensity, setMotionIntensity] = useState<number>(5);
  const [duration, setDuration] = useState<number>(4);
  const [quality, setQuality] = useState<string>('FHD 1080p');
  const [aspectRatio, setAspectRatio] = useState<'16-9' | '9-16' | '1-1'>('16-9');
  const [fps, setFps] = useState<number>(30);
  const [amplifyMotion, setAmplifyMotion] = useState<boolean>(true);
  const [loopVideo, setLoopVideo] = useState<boolean>(true);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [genProgress, setGenProgress] = useState<number>(0);
  const [genStep, setGenStep] = useState<string>('');
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);

  const [history, setHistory] = useState<GenerationHistory[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const playerCanvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const recordRafIdRef = useRef<number | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    try {
      const saved = localStorage.getItem('nexus_video_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setHistory(parsed);
      }
    } catch (e) {
      console.error('Failed to load video history', e);
    }

    return () => {
      isMountedRef.current = false;
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (animationFrameIdRef.current) cancelAnimationFrame(animationFrameIdRef.current);
      if (recordRafIdRef.current) cancelAnimationFrame(recordRafIdRef.current);
      if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
        activeRecorderRef.current.onstop = null;
        try {
          activeRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const persistHistory = (updater: (prev: GenerationHistory[]) => GenerationHistory[]) => {
    setHistory((prev) => {
      const next = updater(prev).slice(0, 12);
      try {
        localStorage.setItem('nexus_video_history', JSON.stringify(next));
      } catch (e) {
        console.warn('Video history storage full, keeping latest entries:', e);
      }
      return next;
    });
  };

  const getProceduralBase64ForPrompt = (promptText: string, aspect: string): string => {
    const canvas = document.createElement('canvas');
    const width = aspect === '16-9' ? 1280 : aspect === '9-16' ? 720 : 1080;
    const height = aspect === '16-9' ? 720 : aspect === '9-16' ? 1280 : 1080;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const p = (promptText || '').toLowerCase();

    if (p.includes('pantai') || p.includes('sunset') || p.includes('laut') || p.includes('beach') || p.includes('ocean')) {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.3, '#3b0764');
      grad.addColorStop(0.6, '#9d174d');
      grad.addColorStop(0.8, '#f97316');
      grad.addColorStop(1.0, '#1e3a8a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.beginPath();
      const sunGrad = ctx.createRadialGradient(width / 2, height * 0.65, width * 0.01, width / 2, height * 0.65, width * 0.18);
      sunGrad.addColorStop(0, '#fef08a');
      sunGrad.addColorStop(0.3, '#f97316');
      sunGrad.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = sunGrad;
      ctx.arc(width / 2, height * 0.65, width * 0.18, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) {
        const y = height * 0.75 + i * (height * 0.05);
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= width; x += 30) {
          const wave = Math.sin(x * 0.01 + i) * 12;
          ctx.lineTo(x, y + wave);
        }
        ctx.stroke();
      }
    } else if (p.includes('cyberpunk') || p.includes('neon') || p.includes('kota') || p.includes('city') || p.includes('futur')) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, width, height);

      const grad = ctx.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, width * 0.8);
      grad.addColorStop(0, 'rgba(147, 51, 234, 0.25)');
      grad.addColorStop(0.5, 'rgba(236, 72, 153, 0.1)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1;
      const horizon = height * 0.55;
      for (let y = horizon; y < height; y += (height - horizon) / 10) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      for (let x = -width * 0.5; x <= width * 1.5; x += width * 0.1) {
        ctx.beginPath();
        ctx.moveTo(width / 2, horizon);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1.5;
      const bldCount = 12;
      const bldWidth = width / bldCount;
      for (let i = 0; i < bldCount; i++) {
        const bldH = 80 + (Math.sin(i * 32.1) + 1) * 110;
        const bx = i * bldWidth;
        const by = horizon - bldH;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.fillRect(bx, by, bldWidth - 5, bldH);
        ctx.strokeRect(bx, by, bldWidth - 5, bldH);

        ctx.fillStyle = '#fef08a';
        for (let wy = by + 20; wy < horizon - 10; wy += 25) {
          for (let wx = bx + 5; wx < bx + bldWidth - 10; wx += 15) {
            if (Math.sin(wx + wy) > 0.1) ctx.fillRect(wx, wy, 2.5, 2.5);
          }
        }
      }
    } else if (p.includes('galaxy') || p.includes('space') || p.includes('angkasa') || p.includes('bintang') || p.includes('star') || p.includes('nebula')) {
      const grad = ctx.createRadialGradient(width / 2, height / 2, 50, width / 2, height / 2, width * 0.75);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.3, '#1e1b4b');
      grad.addColorStop(0.6, '#311042');
      grad.addColorStop(1, '#020617');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'white';
      for (let i = 0; i < 90; i++) {
        const rX = Math.random() * width;
        const rY = Math.random() * height;
        const rSize = 0.5 + Math.random() * 2.5;
        ctx.beginPath();
        ctx.arc(rX, rY, rSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(244, 63, 94, 0.15)';
      ctx.beginPath();
      ctx.arc(width * 0.35, height * 0.4, 110, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.15)';
      ctx.beginPath();
      ctx.arc(width * 0.65, height * 0.55, 140, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#111827');
      grad.addColorStop(0.4, '#311042');
      grad.addColorStop(0.7, '#1e1b4b');
      grad.addColorStop(1, '#090d16');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.45, 80, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
      ctx.beginPath();
      ctx.arc(width * 0.3, height * 0.6, 95, 0, Math.PI * 2);
      ctx.fill();
    }

    return canvas.toDataURL('image/png');
  };

  const loadImage = (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      setNotice('Ukuran foto melebihi batas 10 MB.');
      return;
    }
    setNotice(null);
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setImage(event.target?.result as string);
      setGeneratedVideoUrl(null);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImage(file);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => e.preventDefault();

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) loadImage(file);
  };

  const drawPresetEffect = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    w: number,
    h: number,
    time: number,
    preset: string,
    intensity: number
  ) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();

    const baseFactor = (intensity / 10) * 0.12;
    const factor = amplifyMotion ? baseFactor * 1.15 : baseFactor;

    if (preset === 'cinema-zoom') {
      const scale = 1.0 + time * factor * 0.15;
      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-w / 2, -h / 2);
      ctx.drawImage(img, 0, 0, w, h);
    } else if (preset === 'drone-pan') {
      const tx = Math.sin(time * 0.5) * factor * w * 0.4;
      ctx.translate(tx, 0);
      ctx.scale(1.15, 1.15);
      ctx.drawImage(img, -20, -10, w + 40, h + 20);
    } else if (preset === 'fluid-ripples') {
      ctx.drawImage(img, 0, 0, w, h);
      const rows = 40;
      const rowHeight = h / rows;
      for (let i = 0; i < rows; i++) {
        const wave = Math.sin(time * 4 + i * 0.3) * (factor * 30);
        ctx.drawImage(img, 0, i * rowHeight, w, rowHeight, wave, i * rowHeight, w, rowHeight);
      }
    } else if (preset === 'spark-embers') {
      ctx.drawImage(img, 0, 0, w, h);
      ctx.fillStyle = '#f97316';
      ctx.shadowColor = '#ea580c';
      ctx.shadowBlur = 12;
      const particleCount = 25 + intensity * 3;
      for (let i = 0; i < particleCount; i++) {
        const seedX = (Math.sin(i * 123.45) + 1) / 2;
        const seedY = (Math.cos(i * 543.21) + 1) / 2;
        let px = (seedX * w + (time * (50 + (i % 5)) * (intensity / 5))) % w;
        let py = (seedY * h - (time * (80 + (i % 10)) * (intensity / 5))) % h;
        if (py < 0) py += h;
        if (px > w) px -= w;
        const size = 1.5 + (i % 4);
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (preset === 'cyberpunk-rain') {
      ctx.drawImage(img, 0, 0, w, h);
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1;
      ctx.shadowColor = '#0891b2';
      ctx.shadowBlur = 6;
      const lines = 30 + intensity * 4;
      for (let i = 0; i < lines; i++) {
        const rx = ((Math.sin(i * 99) + 1) / 2) * w;
        const ry = (((Math.cos(i * 33) + 1) / 2) * h + time * (450 + (i % 5) * 50)) % h;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 15);
        ctx.stroke();
      }
    } else if (preset === 'matrix-glitch') {
      ctx.drawImage(img, 0, 0, w, h);
      const glitchStrength = intensity * 0.15;
      if (Math.floor(time * 12) % 4 === 0) {
        ctx.drawImage(
          img,
          0,
          h * 0.3,
          w,
          h * 0.08,
          w * (Math.sin(time * 4) * glitchStrength * 0.05),
          h * 0.34,
          w,
          h * 0.08
        );
        ctx.drawImage(
          img,
          0,
          h * 0.65,
          w,
          h * 0.1,
          w * (Math.cos(time * 6) * glitchStrength * 0.04),
          h * 0.62,
          w,
          h * 0.1
        );
      }
      ctx.fillStyle = 'rgba(34, 197, 94, 0.04)';
      ctx.shadowBlur = 0;
      ctx.fillRect(0, 0, w, h);
    } else if (preset === '3d-orbit') {
      const angle = Math.sin(time * 0.5) * factor * 0.8;
      const scaleVal = 1.1 + Math.abs(angle);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle);
      ctx.scale(scaleVal, scaleVal);
      ctx.translate(-w / 2, -h / 2);
      ctx.drawImage(img, 0, 0, w, h);
    }

    ctx.restore();
  };

  const recordCanvasToVideo = (sourceImage: string, resolvedImageName: string) => {
    const recordCanvas = document.createElement('canvas');
    const width = aspectRatio === '16-9' ? 1280 : aspectRatio === '9-16' ? 720 : 1080;
    const height = aspectRatio === '16-9' ? 720 : aspectRatio === '9-16' ? 1280 : 1080;
    recordCanvas.width = width;
    recordCanvas.height = height;

    const ctx = recordCanvas.getContext('2d');
    if (!ctx) {
      if (isMountedRef.current) {
        setIsGenerating(false);
        setNotice('Kanvas tidak tersedia pada browser ini.');
      }
      return;
    }

    const imgElement = new Image();

    imgElement.onerror = () => {
      if (isMountedRef.current) {
        setIsGenerating(false);
        setNotice('Gagal memuat gambar sumber untuk dirender.');
      }
    };

    imgElement.onload = () => {
      if (!isMountedRef.current) return;
      try {
        if (typeof recordCanvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
          setIsGenerating(false);
          setNotice('Browser tidak mendukung perekaman kanvas secara langsung. Pratinjau tetap tersedia.');
          return;
        }

        const stream = recordCanvas.captureStream(fps);
        const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
        const supportedMime = candidates.find((m) => MediaRecorder.isTypeSupported(m));
        const recorder = supportedMime
          ? new MediaRecorder(stream, { mimeType: supportedMime })
          : new MediaRecorder(stream);

        activeRecorderRef.current = recorder;
        recordedChunksRef.current = [];

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            recordedChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          if (!isMountedRef.current) return;

          const outputMime = recorder.mimeType || supportedMime || 'video/webm';
          const blob = new Blob(recordedChunksRef.current, { type: outputMime });
          const videoMediaId = `studio_vid_${Date.now()}`;
          const persistentUrl = await saveMediaItem(
            videoMediaId,
            blob,
            outputMime,
            `${resolvedImageName || 'nexus_video'}.webm`
          );

          if (!isMountedRef.current) return;
          setGeneratedVideoUrl(persistentUrl);
          setIsGenerating(false);

          const presetInfo = PRESETS.find((p) => p.id === selectedPreset);
          const newRecord: GenerationHistory = {
            id: `vid_${Date.now()}`,
            imageUrl: sourceImage,
            imageName: resolvedImageName || 'Hasil Render',
            videoMediaId,
            prompt: prompt || presetInfo?.label || 'Custom',
            preset: selectedPreset,
            presetLabel: presetInfo?.label || 'Custom',
            duration,
            intensity: motionIntensity,
            timestamp: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
          };

          persistHistory((prev) => [newRecord, ...prev]);
        };

        let start: number | null = null;
        recorder.start(250);

        const animateAndRecord = (timestamp: number) => {
          if (!isMountedRef.current) {
            if (recorder.state !== 'inactive') {
              recorder.onstop = null;
              try {
                recorder.stop();
              } catch {
                // ignore
              }
            }
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          if (!start) start = timestamp;
          const elapsed = (timestamp - start) / 1000;
          setCurrentTime(Math.min(elapsed, duration));
          drawPresetEffect(
            ctx,
            imgElement,
            recordCanvas.width,
            recordCanvas.height,
            elapsed,
            selectedPreset,
            motionIntensity
          );

          if (elapsed < duration) {
            recordRafIdRef.current = requestAnimationFrame(animateAndRecord);
          } else if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        };

        recordRafIdRef.current = requestAnimationFrame(animateAndRecord);
      } catch (err) {
        console.error('MediaRecorder error:', err);
        if (isMountedRef.current) {
          setIsGenerating(false);
          setNotice('Browser tidak mendukung perekaman WebM secara langsung. Pratinjau kanvas tetap tersedia.');
        }
      }
    };

    imgElement.src = sourceImage;
  };

  const handleEnhanceVideoPrompt = async () => {
    const clean = prompt.trim();
    if (!clean || enhancingPrompt) return;
    setEnhancingPrompt(true);
    setNotice(null);
    try {
      const candidates = getApiCandidates('/api/media/enhance-prompt');
      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: clean, kind: 'video' }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) continue;
          const data = raw ? JSON.parse(raw) : {};
          if (res.ok && data.enhancedPrompt) {
            setPrompt(data.enhancedPrompt);
            break;
          }
        } catch {
          // try next
        }
      }
    } finally {
      setEnhancingPrompt(false);
    }
  };

  const generateAiKeyframe = async (promptText: string, ratio: '16-9' | '9-16' | '1-1'): Promise<string | null> => {
    const candidates = getApiCandidates('/api/media/generate-image');
    for (const url of candidates) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: promptText, aspectRatio: ratio }),
        });
        const raw = await res.text();
        if (isHtmlResponse(raw, res.headers.get('content-type'))) continue;
        const data = raw ? JSON.parse(raw) : {};
        if (res.ok && data?.dataUrl) {
          return String(data.dataUrl);
        }
      } catch {
        // try next
      }
    }
    return null;
  };

  const startRecordingFlow = (activeImage: string, resolvedName: string, presetLabel: string) => {
    const steps =
      videoMode === 'teks-to-video'
        ? [
            'Menyiapkan gambar AI tanpa watermark...',
            'Menghitung vektor gerak kamera...',
            `Menerapkan preset ${presetLabel}...`,
            'Merekam frame animasi ke kanvas...',
            'Menyelesaikan ekspor WebM bersih...',
          ]
        : [
            'Memuat struktur gambar sumber...',
            'Menghitung vektor gerak kamera...',
            `Menerapkan preset ${presetLabel}...`,
            'Merekam frame animasi ke kanvas...',
            'Menyelesaikan ekspor WebM bersih...',
          ];

    let currentStepIdx = 0;
    let currentProg = videoMode === 'teks-to-video' ? 35 : 0;
    setGenStep(steps[0]);
    setGenProgress(currentProg);

    if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    progressTimerRef.current = setInterval(() => {
      if (!isMountedRef.current) {
        if (progressTimerRef.current) clearInterval(progressTimerRef.current);
        return;
      }

      currentProg = Math.min(100, currentProg + 3);
      const stepTrigger = Math.floor(100 / steps.length);
      if (currentProg > 0 && currentProg % stepTrigger === 0 && currentStepIdx < steps.length - 1) {
        currentStepIdx += 1;
        setGenStep(steps[currentStepIdx]);
      }

      setGenProgress(currentProg);

      if (currentProg >= 100) {
        if (progressTimerRef.current) {
          clearInterval(progressTimerRef.current);
          progressTimerRef.current = null;
        }
        recordCanvasToVideo(activeImage, resolvedName);
      }
    }, 55);
  };

  const handleGenerate = async () => {
    if (isGenerating) return;
    setNotice(null);
    let activeImage = image;
    let resolvedName = imageName;
    const presetLabel = PRESETS.find((p) => p.id === selectedPreset)?.label || selectedPreset;

    if (videoMode === 'teks-to-video') {
      const activePrompt = prompt.trim() || 'Cinematic tropical beach at golden sunset, calm waves, ultra detailed';
      setIsGenerating(true);
      setGenProgress(10);
      setGenStep('Membuat gambar AI utama tanpa watermark...');
      setGeneratedVideoUrl(null);

      const aiImage = await generateAiKeyframe(activePrompt, aspectRatio);
      if (!isMountedRef.current) return;

      if (aiImage) {
        resolvedName = `neuks_ai_${Date.now().toString().slice(-6)}.png`;
        activeImage = aiImage;
      } else {
        setNotice('Layanan gambar AI sedang sibuk — beralih sementara ke latar sinematik lokal tanpa watermark.');
        resolvedName = `neuks_scene_${Date.now().toString().slice(-6)}.png`;
        activeImage = getProceduralBase64ForPrompt(activePrompt, aspectRatio);
      }

      setImage(activeImage);
      setImageName(resolvedName);
      startRecordingFlow(activeImage, resolvedName, presetLabel);
      return;
    }

    if (!activeImage) {
      setNotice('Pilih gambar atau masukkan deskripsi video terlebih dahulu.');
      return;
    }

    setIsGenerating(true);
    setGenProgress(0);
    setGeneratedVideoUrl(null);
    startRecordingFlow(activeImage, resolvedName, presetLabel);
  };

  useEffect(() => {
    if (!image || isGenerating || !isPlaying || generatedVideoUrl) {
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
        animationFrameIdRef.current = null;
      }
      return;
    }

    const canvas = playerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const imgElement = new Image();

    imgElement.onload = () => {
      if (cancelled) return;
      const targetW = aspectRatio === '16-9' ? 640 : aspectRatio === '9-16' ? 360 : 480;
      const targetH = aspectRatio === '16-9' ? 360 : aspectRatio === '9-16' ? 640 : 480;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const startTime = Date.now();
      const renderLoop = () => {
        if (cancelled) return;
        const elapsedSeconds = ((Date.now() - startTime) / 1000) % duration;
        setCurrentTime(elapsedSeconds);
        drawPresetEffect(ctx, imgElement, canvas.width, canvas.height, elapsedSeconds, selectedPreset, motionIntensity);
        animationFrameIdRef.current = requestAnimationFrame(renderLoop);
      };

      animationFrameIdRef.current = requestAnimationFrame(renderLoop);
    };

    imgElement.src = image;

    return () => {
      cancelled = true;
      if (animationFrameIdRef.current) cancelAnimationFrame(animationFrameIdRef.current);
    };
  }, [image, isPlaying, selectedPreset, motionIntensity, duration, aspectRatio, isGenerating, generatedVideoUrl, amplifyMotion]);

  const handleDownloadRecorded = () => {
    if (!generatedVideoUrl) return;
    const link = document.createElement('a');
    link.href = generatedVideoUrl;
    link.setAttribute('download', `neuks_video_${Date.now()}.webm`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadSourcePhoto = () => {
    if (!image) return;
    const link = document.createElement('a');
    link.href = image;
    link.setAttribute('download', `neuks_foto_${Date.now()}.png`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteHistoryItem = (id: string) => {
    persistHistory((prev) => prev.filter((h) => h.id !== id));
  };

  const handleApplyHistoryItem = async (item: GenerationHistory) => {
    setImage(item.imageUrl);
    setImageName(item.imageName);
    setPrompt(item.prompt);
    setSelectedPreset(item.preset);
    setMotionIntensity(item.intensity);
    setDuration(item.duration);
    setGeneratedVideoUrl(null);
    if (item.videoMediaId) {
      const url = await getMediaUrl(item.videoMediaId);
      if (url) setGeneratedVideoUrl(url);
    }
  };

  return (
    <div className="fixed inset-0 bg-bg z-50 overflow-y-auto flex flex-col md:flex-row min-w-0 transition-colors duration-200">
      {/* Controls Sidebar */}
      <div className="w-full md:w-[440px] lg:w-[460px] border-b md:border-b-0 md:border-r border-text-secondary/15 flex flex-col bg-surface p-5 shrink-0">
        <div className="flex items-center justify-between border-b border-text-secondary/10 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-accent rounded-xl flex items-center justify-center text-bg">
              <Video size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text-main tracking-tight">Studio Foto & Video</h3>
              <p className="text-xs text-text-secondary">Hasil AI Bersih · Tanpa Watermark</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 border border-text-secondary/15 hover:bg-panel rounded-xl text-text-secondary hover:text-text-main transition-colors cursor-pointer text-xs font-semibold flex items-center gap-1.5"
          >
            <X size={14} />
            <span>Kembali</span>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto pr-1 scrollbar-thin">
          {notice && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-600 dark:text-amber-400">
              {notice}
            </div>
          )}

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-panel border border-text-secondary/10 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setVideoMode('foto-to-video');
                setGeneratedVideoUrl(null);
              }}
              className={`py-2 px-3 text-center rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                videoMode === 'foto-to-video'
                  ? 'bg-accent text-bg shadow-sm'
                  : 'text-text-secondary hover:text-text-main'
              }`}
            >
              Animasi Foto
            </button>
            <button
              type="button"
              onClick={() => {
                setVideoMode('teks-to-video');
                setGeneratedVideoUrl(null);
              }}
              className={`py-2 px-3 text-center rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                videoMode === 'teks-to-video'
                  ? 'bg-accent text-bg shadow-sm'
                  : 'text-text-secondary hover:text-text-main'
              }`}
            >
              Teks ke Video
            </button>
          </div>

          {videoMode === 'foto-to-video' ? (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                <ImageIcon size={14} className="text-accent" />
                1. Pilih Foto Sumber
              </label>

              {!image ? (
                <div
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-36 border-2 border-dashed border-text-secondary/20 hover:border-accent/50 hover:bg-panel/60 rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all p-4 group"
                >
                  <div className="w-10 h-10 rounded-xl bg-panel flex items-center justify-center text-text-secondary group-hover:text-accent transition-colors mb-2.5">
                    <Upload size={18} />
                  </div>
                  <span className="text-xs font-semibold text-text-main">Pilih atau Seret Foto</span>
                  <span className="text-[11px] text-text-secondary mt-1">PNG, JPG maks 10 MB</span>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
              ) : (
                <div className="relative group rounded-xl overflow-hidden border border-text-secondary/15 aspect-video bg-zinc-950">
                  <img src={image} alt="Source" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-white text-black hover:opacity-90 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload size={12} /> Ganti
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImage(null);
                        setImageName('');
                        setGeneratedVideoUrl(null);
                      }}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={12} /> Hapus
                    </button>
                  </div>
                  <div className="absolute bottom-2 left-2 right-2 bg-black/80 backdrop-blur-md px-2.5 py-1.5 rounded-lg text-[11px] font-mono text-white/90 truncate flex items-center gap-1.5">
                    <Check size={12} className="text-emerald-400 shrink-0" />
                    <span className="truncate">{imageName || 'image.png'}</span>
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 bg-panel border border-text-secondary/10 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                  <Sparkles size={14} className="text-accent" />
                  1. Deskripsi Adegan Video
                </label>
                <button
                  type="button"
                  disabled={!prompt.trim() || enhancingPrompt || isGenerating}
                  onClick={() => void handleEnhanceVideoPrompt()}
                  className="px-2.5 py-1 rounded-full bg-surface hover:bg-card border border-text-secondary/15 text-[11px] font-semibold text-text-main cursor-pointer disabled:opacity-40"
                >
                  {enhancingPrompt ? 'Memperbagus...' : 'Perbagus AI'}
                </button>
              </div>

              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Contoh: matahari terbenam di pantai tropis, kota cyberpunk penuh neon, atau nebula galaksi..."
                className="w-full bg-bg border border-text-secondary/20 rounded-xl px-3.5 py-2.5 text-text-main text-xs font-medium placeholder:text-text-secondary/45 outline-none focus:border-accent min-h-[82px] resize-none leading-relaxed"
              />

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-text-secondary block">Inspirasi Cepat</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: 'Pantai Tropis',
                      text: 'Matahari terbenam di pantai tropis yang indah dengan deburan ombak laut yang tenang.',
                      preset: 'fluid-ripples',
                    },
                    {
                      label: 'Kota Cyberpunk',
                      text: 'Pemandangan kota masa depan cyberpunk penuh papan reklame neon futuristik.',
                      preset: 'cyberpunk-rain',
                    },
                    {
                      label: 'Galaksi Nebula',
                      text: 'Perjalanan dinamis melesat melewati pusaran galaksi nebula kosmik.',
                      preset: '3d-orbit',
                    },
                    {
                      label: 'Aura Abstrak',
                      text: 'Gelombang aura abstrak bernuansa cairan cahaya hangat dan ungu.',
                      preset: 'spark-embers',
                    },
                  ].map((item, id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setPrompt(item.text);
                        setSelectedPreset(item.preset);
                        setGeneratedVideoUrl(null);
                      }}
                      className="px-2.5 py-1 border border-text-secondary/15 hover:border-accent bg-surface rounded-lg text-[11px] font-medium text-text-secondary hover:text-text-main transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Presets */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
              <Sliders size={14} className="text-accent" />
              2. Preset Gerakan Kamera
            </label>
            <div className="grid grid-cols-1 gap-2">
              {PRESETS.map((p) => {
                const isActive = selectedPreset === p.id;
                const PresIcon = p.icon;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(p.id);
                      setGeneratedVideoUrl(null);
                    }}
                    className={`p-3 text-left rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                      isActive
                        ? 'bg-panel border-accent text-text-main shadow-sm'
                        : 'border-text-secondary/15 hover:bg-panel/60 text-text-secondary'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-accent text-bg' : 'bg-panel text-text-secondary'
                      }`}
                    >
                      <PresIcon size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-semibold text-text-main leading-tight">{p.label}</h4>
                      <p className="text-[11px] text-text-secondary mt-0.5 leading-snug">{p.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Parameters */}
          <div className="bg-panel border border-text-secondary/10 rounded-2xl p-4 space-y-4">
            <h4 className="text-xs font-bold text-text-main flex items-center gap-1.5 border-b border-text-secondary/10 pb-2.5">
              <Film size={13} className="text-accent" />
              Parameter Render
            </h4>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Intensitas Gerak</span>
                <span className="font-mono font-semibold text-text-main">{motionIntensity}x</span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={motionIntensity}
                onChange={(e) => {
                  setMotionIntensity(parseInt(e.target.value, 10));
                  setGeneratedVideoUrl(null);
                }}
                className="w-full accent-accent bg-surface h-1.5 cursor-pointer rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-text-secondary">Durasi</span>
                <select
                  value={duration}
                  onChange={(e) => {
                    setDuration(parseInt(e.target.value, 10));
                    setGeneratedVideoUrl(null);
                  }}
                  className="w-full bg-surface border border-text-secondary/20 rounded-xl px-2.5 py-2 text-text-main text-xs font-medium outline-none cursor-pointer focus:border-accent"
                >
                  <option value="4">4 Detik</option>
                  <option value="8">8 Detik</option>
                  <option value="12">12 Detik</option>
                </select>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-text-secondary">Resolusi</span>
                <select
                  value={quality}
                  onChange={(e) => setQuality(e.target.value)}
                  className="w-full bg-surface border border-text-secondary/20 rounded-xl px-2.5 py-2 text-text-main text-xs font-medium outline-none cursor-pointer focus:border-accent"
                >
                  <option value="HD 720p">HD 720p</option>
                  <option value="FHD 1080p">Full HD 1080p</option>
                </select>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-text-secondary">Rasio Aspek</span>
                <select
                  value={aspectRatio}
                  onChange={(e) => {
                    setAspectRatio(e.target.value as any);
                    setGeneratedVideoUrl(null);
                  }}
                  className="w-full bg-surface border border-text-secondary/20 rounded-xl px-2.5 py-2 text-text-main text-xs font-medium outline-none cursor-pointer focus:border-accent"
                >
                  <option value="16-9">16:9 (Landscape)</option>
                  <option value="9-16">9:16 (Vertikal)</option>
                  <option value="1-1">1:1 (Persegi)</option>
                </select>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-text-secondary">Frame Rate</span>
                <select
                  value={fps}
                  onChange={(e) => {
                    setFps(parseInt(e.target.value, 10));
                    setGeneratedVideoUrl(null);
                  }}
                  className="w-full bg-surface border border-text-secondary/20 rounded-xl px-2.5 py-2 text-text-main text-xs font-medium outline-none cursor-pointer focus:border-accent"
                >
                  <option value="24">24 FPS</option>
                  <option value="30">30 FPS</option>
                  <option value="60">60 FPS</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-text-secondary/10 space-y-2 text-xs text-text-secondary">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={amplifyMotion}
                  onChange={(e) => {
                    setAmplifyMotion(e.target.checked);
                    setGeneratedVideoUrl(null);
                  }}
                  className="rounded accent-accent"
                />
                <span>Perhalus transisi gerakan</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={loopVideo}
                  onChange={(e) => setLoopVideo(e.target.checked)}
                  className="rounded accent-accent"
                />
                <span>Putar berulang (Loop)</span>
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={
              (videoMode === 'foto-to-video' && !image) ||
              (videoMode === 'teks-to-video' && !prompt.trim()) ||
              isGenerating
            }
            className="w-full flex items-center justify-center gap-2 bg-accent text-bg hover:opacity-90 font-semibold py-3.5 px-6 rounded-xl transition-all cursor-pointer text-xs shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles size={15} />
            <span>Buat Video Sekarang</span>
          </button>
        </div>
      </div>

      {/* Preview Panel (Right) */}
      <div className="flex-1 flex flex-col min-w-0 bg-bg">
        <div className="h-14 border-b border-text-secondary/15 flex items-center px-6 justify-between bg-surface/60 backdrop-blur-md sticky top-0 z-10">
          <span className="text-xs font-semibold text-text-main">Pratinjau & Ekspor Video</span>
          <span className="text-xs font-mono text-text-secondary">
            {aspectRatio.replace('-', ':')} · {fps} FPS · {duration}d
          </span>
        </div>

        <div className="flex-1 flex flex-col justify-center items-center p-6 md:p-10">
          <AnimatePresence mode="wait">
            {((videoMode === 'foto-to-video' && !image) ||
              (videoMode === 'teks-to-video' && !image && !prompt.trim())) &&
              !isGenerating && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-center max-w-sm"
                >
                  <div className="w-14 h-14 bg-accent rounded-2xl flex items-center justify-center text-bg shadow-md mx-auto mb-5">
                    <Video size={22} />
                  </div>
                  <h3 className="text-base font-bold text-text-main mb-2">
                    {videoMode === 'foto-to-video' ? 'Belum Ada Gambar Dipilih' : 'Masukkan Deskripsi Video'}
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {videoMode === 'foto-to-video'
                      ? 'Pilih atau seret foto di panel kiri, lalu pilih preset gerakan kamera untuk membuat video animasi.'
                      : 'Tulis konsep adegan di panel kiri, pilih preset gerakan, lalu klik Buat Video Sekarang.'}
                  </p>
                </motion.div>
              )}

            {isGenerating && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="w-full max-w-md p-6 bg-surface border border-text-secondary/15 rounded-3xl shadow-xl text-center space-y-5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
                    <span>Memproses Video...</span>
                    <span className="font-mono font-bold text-text-main">{genProgress}%</span>
                  </div>
                  <div className="w-full bg-panel h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-accent h-full transition-all duration-200"
                      style={{ width: `${genProgress}%` }}
                    />
                  </div>
                </div>
                <p className="text-xs font-mono text-text-secondary">{genStep}</p>
              </motion.div>
            )}

            {image && !isGenerating && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="w-full max-w-full flex flex-col items-center gap-4"
              >
                <div
                  className={`border border-text-secondary/15 rounded-3xl overflow-hidden shadow-xl relative group bg-zinc-950 select-none ${
                    aspectRatio === '16-9'
                      ? 'w-full max-w-[820px] aspect-video'
                      : aspectRatio === '9-16'
                      ? 'w-auto max-w-[340px] aspect-[9/16]'
                      : 'w-full max-w-[480px] aspect-square'
                  }`}
                  style={{ maxHeight: 'calc(100vh - 280px)' }}
                >
                  {generatedVideoUrl ? (
                    <video
                      src={generatedVideoUrl}
                      autoPlay={isPlaying}
                      loop={loopVideo}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <canvas ref={playerCanvasRef} className="w-full h-full object-cover" />
                  )}

                  <div className="absolute top-3.5 left-3.5 bg-black/75 backdrop-blur-md px-3 py-1 rounded-xl border border-white/10 text-[11px] font-mono text-white/90">
                    {PRESETS.find((p) => p.id === selectedPreset)?.label}
                  </div>

                  <div className="absolute bottom-3.5 inset-x-3.5 bg-black/80 backdrop-blur-md border border-white/10 rounded-2xl p-3 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex flex-wrap items-center justify-between gap-3 text-white">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsPlaying(!isPlaying)}
                        className="w-8 h-8 rounded-xl bg-white text-black hover:opacity-90 transition-all flex items-center justify-center cursor-pointer"
                      >
                        {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                      </button>
                      <span className="text-xs font-mono text-zinc-300">
                        {currentTime.toFixed(1)}s / {duration}s
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {image && (
                        <button
                          type="button"
                          onClick={handleDownloadSourcePhoto}
                          className="bg-white/15 hover:bg-white/25 text-white py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Download size={13} />
                          <span>Foto PNG</span>
                        </button>
                      )}
                      {generatedVideoUrl ? (
                        <button
                          type="button"
                          onClick={handleDownloadRecorded}
                          className="bg-emerald-500 hover:bg-emerald-600 text-white py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Download size={13} />
                          <span>Unduh WebM</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono text-zinc-300">
                          Klik "Buat Video" untuk ekspor
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="px-3.5 py-2 border border-text-secondary/15 rounded-xl hover:bg-surface text-text-secondary hover:text-text-main transition-colors text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>{isPlaying ? 'Jeda Pratinjau' : 'Putar Pratinjau'}</span>
                  </button>
                  {generatedVideoUrl && (
                    <button
                      type="button"
                      onClick={handleDownloadRecorded}
                      className="px-4 py-2 bg-accent text-bg rounded-xl hover:opacity-90 transition-opacity text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={13} />
                      <span>Unduh Hasil Video</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {history.length > 0 && (
          <div className="border-t border-text-secondary/15 bg-surface/60 p-4 shrink-0">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-xs font-semibold text-text-secondary">
                Riwayat Kreasi Video ({history.length})
              </span>
              <button
                type="button"
                onClick={() => persistHistory(() => [])}
                className="text-xs text-rose-500 hover:underline font-medium cursor-pointer"
              >
                Bersihkan
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto py-1 scrollbar-thin">
              {history.map((h) => (
                <div
                  key={h.id}
                  onClick={() => handleApplyHistoryItem(h)}
                  className="w-40 bg-surface border border-text-secondary/15 hover:border-accent/50 rounded-xl p-2 shrink-0 cursor-pointer transition-all flex flex-col gap-1.5 relative group"
                >
                  <div className="aspect-video bg-zinc-950 rounded-lg overflow-hidden relative">
                    <img src={h.imageUrl} alt={h.imageName} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteHistoryItem(h.id);
                      }}
                      className="absolute top-1.5 right-1.5 bg-black/75 hover:bg-rose-600 p-1 rounded text-white opacity-75 sm:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div className="text-left">
                    <p className="text-[11px] font-semibold text-text-main truncate">{h.imageName}</p>
                    <p className="text-[10px] text-text-secondary truncate">{h.presetLabel}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
