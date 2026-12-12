import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  RotateCw,
  Sun,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { buildPdfProxyUrl, downloadPdfFile, PDF_VIEWER_EVENT } from '../services/batchService';
import { PdfBookmarkItem } from '../types';
import { auth } from '../lib/firebase';
import {
  instituteFetch,
  signInstituteProxyUrlClient,
} from '../services/instituteLockService';

const LOCAL_BOOKMARKS_KEY = 'studycloud_pdf_bookmarks_v1';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfOpenDetail {
  url: string;
  title?: string;
  ref?: string;
}

type ViewerMode = 'pdf' | 'image' | 'iframe';
type FitMode = 'width' | 'page';

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  rotation: number;
  fitMode: FitMode;
  containerWidth: number;
  containerHeight: number;
  nightMode: boolean;
  scrollRoot: HTMLDivElement | null;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  rotation,
  fitMode,
  containerWidth,
  containerHeight,
  nightMode,
  scrollRoot,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shouldRender, setShouldRender] = useState(pageNumber <= 3);
  const [rendered, setRendered] = useState(false);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({
    w: Math.max(280, Math.min(containerWidth - 28, 760)),
    h: Math.round(Math.max(280, Math.min(containerWidth - 28, 760)) * 1.35),
  });

  // Virtualized viewport activation so 100+ page notes never exhaust mobile canvas memory
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldRender(true);
          }
        }
      },
      {
        root: scrollRoot,
        rootMargin: '1100px 0px',
        threshold: 0.01,
      }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [scrollRoot]);

  useEffect(() => {
    if (!shouldRender) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const availW = Math.max(280, Math.min(containerWidth - 32, 1080));
        const availH = Math.max(320, containerHeight - 96);
        const fitWidthScale = availW / Math.max(1, baseViewport.width);
        const fitPageScale = Math.min(
          fitWidthScale,
          availH / Math.max(1, baseViewport.height)
        );
        const targetScale =
          (fitMode === 'page' ? fitPageScale : fitWidthScale) * scale;

        const viewport = page.getViewport({ scale: targetScale, rotation });
        const cssW = Math.max(220, Math.floor(viewport.width));
        const cssH = Math.max(220, Math.floor(viewport.height));
        setBoxSize({ w: cssW, h: cssH });

        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        let outputScale = Math.min(3.5, Math.max(2.0, dpr * 1.85));

        // Guard against mobile GPU/2D canvas allocation caps
        const maxDim = 3840;
        const maxPixels = 12_000_000;
        if (viewport.width * outputScale > maxDim || viewport.height * outputScale > maxDim) {
          outputScale = Math.min(outputScale, maxDim / Math.max(viewport.width, viewport.height));
        }
        if (viewport.width * viewport.height * outputScale * outputScale > maxPixels) {
          outputScale = Math.min(
            outputScale,
            Math.sqrt(maxPixels / Math.max(1, viewport.width * viewport.height))
          );
        }
        outputScale = Math.max(1.25, outputScale);

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const transform =
          outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

        renderTask = page.render({
          canvasContext: ctx,
          transform,
          viewport,
        } as any);

        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        // ignore aborted render tasks on quick zoom/rotate/close
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, scale, rotation, fitMode, containerWidth, containerHeight, shouldRender]);

  return (
    <div ref={wrapperRef} className="relative flex flex-col items-center">
      <div
        className={`relative overflow-hidden rounded-sm shadow-[0_6px_28px_rgba(0,0,0,0.48)] transition-colors ${
          nightMode ? 'bg-[#1e1f22]' : 'bg-white'
        }`}
        style={{
          minWidth: `${boxSize.w}px`,
          minHeight: rendered ? undefined : `${boxSize.h}px`,
        }}
      >
        {!rendered && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-[#9aa0a6]">
            <Loader2 className="h-5 w-5 animate-spin mr-2 text-[#8ab4f8]" />
            <span>Rendering page {pageNumber}...</span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          className={`block max-w-full ${nightMode ? 'invert hue-rotate-180 contrast-95' : ''}`}
        />
      </div>
    </div>
  );
};

interface PdfThumbnailProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  onSelect: (p: number) => void;
}

const PdfThumbnailItem: React.FC<PdfThumbnailProps> = ({
  pdfDoc,
  pageNumber,
  isActive,
  onSelect,
}) => {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);
  const holderRef = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(pageNumber <= 8);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVisible(true);
      },
      { rootMargin: '300px 0px', threshold: 0.01 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: pdfjsLib.RenderTask | null = null;
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const thumbScale = 132 / Math.max(1, base.width);
        const vp = page.getViewport({ scale: thumbScale });
        const canvas = thumbRef.current;
        if (!canvas || cancelled) return;
        canvas.width = Math.max(80, Math.floor(vp.width));
        canvas.height = Math.max(80, Math.floor(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        task = page.render({ canvasContext: ctx, viewport: vp } as any);
        await task.promise;
        if (!cancelled) setReady(true);
      } catch {
        // ignore cancel
      }
    })();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // ignore
      }
    };
  }, [pdfDoc, pageNumber, visible]);

  return (
    <button
      ref={holderRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      className={`group w-full flex flex-col items-center gap-1.5 rounded-xl p-2 transition ${
        isActive
          ? 'bg-[#8ab4f8]/15 ring-2 ring-[#8ab4f8]'
          : 'hover:bg-white/5'
      }`}
    >
      <div className="relative w-full overflow-hidden rounded bg-white shadow-md min-h-[96px] flex items-center justify-center">
        {!ready && (
          <span className="font-mono text-[10px] text-slate-400">P.{pageNumber}</span>
        )}
        <canvas ref={thumbRef} className="block w-full h-auto" />
      </div>
      <span
        className={`font-mono text-[11px] font-bold tabular-nums ${
          isActive ? 'text-[#8ab4f8]' : 'text-[#9aa0a6]'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
};

export const PdfViewerModal: React.FC = () => {
  const [pdfRequest, setPdfRequest] = useState<PdfOpenDetail | null>(null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>('pdf');
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [imageObjectUrl, setImageObjectUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [nightMode, setNightMode] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [bookmarks, setBookmarks] = useState<PdfBookmarkItem[]>([]);
  const [showThumbnailsDrawer, setShowThumbnailsDrawer] = useState(false);
  const [showBookmarksDrawer, setShowBookmarksDrawer] = useState(false);
  const [bookmarkNote, setBookmarkNote] = useState('');
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [signedExternalUrl, setSignedExternalUrl] = useState<string>('');
  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 900,
    h: typeof window !== 'undefined' ? window.innerHeight : 700,
  });

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const loadBookmarks = useCallback(async () => {
    let localItems: PdfBookmarkItem[] = [];
    try {
      const raw = localStorage.getItem(LOCAL_BOOKMARKS_KEY);
      localItems = raw ? JSON.parse(raw) : [];
    } catch {
      localItems = [];
    }
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      setBookmarks(Array.isArray(localItems) ? localItems : []);
      return;
    }
    try {
      const res = await fetch('/api/bookmarks', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (data?.success && Array.isArray(data.bookmarks)) {
        setBookmarks(data.bookmarks);
        try {
          localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(data.bookmarks));
        } catch {
          // ignore
        }
        return;
      }
    } catch {
      // fall back to local
    }
    setBookmarks(Array.isArray(localItems) ? localItems : []);
  }, []);

  useEffect(() => {
    const handler = (evt: Event) => {
      const detail = (evt as CustomEvent<PdfOpenDetail>).detail;
      if (detail?.url) {
        setPdfRequest({
          url: detail.url,
          title: detail.title || 'Study Notes.pdf',
          ref: detail.ref,
        });
        setViewerMode('pdf');
        setZoom(1);
        setRotation(0);
        setFitMode('width');
        setCurrentPage(1);
        setPageInput('1');
        setDownloaded(false);
        setShowBookmarksDrawer(false);
        setShowThumbnailsDrawer(false);
        void loadBookmarks();
      }
    };
    window.addEventListener(PDF_VIEWER_EVENT, handler);
    return () => window.removeEventListener(PDF_VIEWER_EVENT, handler);
  }, [loadBookmarks]);

  useEffect(() => {
    if (!pdfRequest) return;
    const onResize = () => {
      setContainerSize({
        w: scrollContainerRef.current?.clientWidth || window.innerWidth,
        h: scrollContainerRef.current?.clientHeight || window.innerHeight,
      });
    };
    onResize();
    window.addEventListener('resize', onResize);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPdfRequest(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [pdfRequest, showThumbnailsDrawer, showBookmarksDrawer]);

  const cleanupImageObjectUrl = useCallback(() => {
    setImageObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const loadPdfDocument = useCallback(
    async (url: string, title: string, ref?: string) => {
      setLoading(true);
      setError(null);
      setNumPages(0);
      cleanupImageObjectUrl();

      if (loadingTaskRef.current) {
        try {
          await loadingTaskRef.current.destroy();
        } catch {
          // ignore
        }
        loadingTaskRef.current = null;
      }

      const isLocalBlob = url.startsWith('blob:') || url.startsWith('data:');
      const fetchTarget = isLocalBlob ? url : buildPdfProxyUrl(url, title, false, ref);

      try {
        const res = isLocalBlob ? await fetch(fetchTarget) : await instituteFetch(fetchTarget);
        if (!res.ok) {
          throw new Error(`Could not load file (${res.status})`);
        }
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const bytes = await res.arrayBuffer();
        if (!bytes || bytes.byteLength === 0) {
          throw new Error('Received empty file from server.');
        }

        const u8 = new Uint8Array(bytes);
        const isPdfMagic =
          u8.length >= 5 &&
          u8[0] === 0x25 &&
          u8[1] === 0x50 &&
          u8[2] === 0x44 &&
          u8[3] === 0x46 &&
          u8[4] === 0x2d;
        const isImage =
          !isPdfMagic &&
          (ct.startsWith('image/') ||
            /\.(png|jpe?g|webp|gif|svg|bmp)(\?|$)/i.test(url) ||
            /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(title));

        if (isImage) {
          const blob = new Blob([u8], { type: ct.startsWith('image/') ? ct : 'image/png' });
          const objUrl = URL.createObjectURL(blob);
          setPdfDoc(null);
          setNumPages(1);
          setImageObjectUrl(objUrl);
          setViewerMode('image');
          return;
        }

        const task = pdfjsLib.getDocument({
          data: u8,
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
          iccUrl: '/pdfjs/iccs/',
          wasmUrl: '/pdfjs/wasm/',
          useSystemFonts: true,
        });
        loadingTaskRef.current = task;
        const doc = await task.promise;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setViewerMode('pdf');
      } catch (err: any) {
        setPdfDoc(null);
        // If it's another non-PDF document type or unusual PDF, still keep native iframe fallback ready
        setError(err?.message || 'Unable to render this file in HD mode.');
      } finally {
        setLoading(false);
      }
    },
    [cleanupImageObjectUrl]
  );

  useEffect(() => {
    if (!pdfRequest) {
      cleanupImageObjectUrl();
      if (pdfDoc) {
        const docAny = pdfDoc as unknown as {
          destroy?: () => Promise<void>;
          cleanup?: () => Promise<void>;
        };
        if (typeof docAny.destroy === 'function') {
          docAny.destroy().catch(() => {});
        } else if (typeof docAny.cleanup === 'function') {
          docAny.cleanup().catch(() => {});
        }
        setPdfDoc(null);
      }
      return;
    }
    void loadPdfDocument(pdfRequest.url, pdfRequest.title || 'Study Notes.pdf', pdfRequest.ref);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfRequest]);

  useEffect(() => {
    if (!pdfRequest) {
      setSignedExternalUrl('');
      return;
    }
    const isLocalBlob =
      pdfRequest.url.startsWith('blob:') || pdfRequest.url.startsWith('data:');
    if (isLocalBlob) {
      setSignedExternalUrl(pdfRequest.url);
      return;
    }
    const baseProxy = buildPdfProxyUrl(
      pdfRequest.url,
      pdfRequest.title || 'Study Notes.pdf',
      false,
      pdfRequest.ref
    );
    setSignedExternalUrl(baseProxy);
    if (pdfRequest.ref && !/[?&]itok=/.test(baseProxy)) {
      let cancelled = false;
      void signInstituteProxyUrlClient(baseProxy, pdfRequest.ref).then((signed) => {
        if (!cancelled && signed) setSignedExternalUrl(signed);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [pdfRequest]);

  useEffect(() => {
    if (!pdfRequest || viewerMode !== 'pdf' || numPages === 0 || !scrollContainerRef.current) return;
    const root = scrollContainerRef.current;
    const obs = new IntersectionObserver(
      (entries) => {
        let bestPage = currentPage;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const pg = Number((entry.target as HTMLElement).dataset.page || 1);
            bestRatio = entry.intersectionRatio;
            bestPage = pg;
          }
        }
        if (bestRatio > 0) setCurrentPage(bestPage);
      },
      { root, threshold: [0.2, 0.5, 0.8] }
    );
    Object.values(pageRefs.current).forEach((el) => {
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [pdfRequest, viewerMode, numPages, zoom, rotation, fitMode]);

  if (!pdfRequest) return null;

  const title = pdfRequest.title || 'Study Notes.pdf';
  const isLocalPdfUrl =
    pdfRequest.url.startsWith('blob:') || pdfRequest.url.startsWith('data:');
  const proxyUrl = isLocalPdfUrl
    ? pdfRequest.url
    : signedExternalUrl || buildPdfProxyUrl(pdfRequest.url, title, false, pdfRequest.ref);
  const currentPdfBookmarks = bookmarks.filter((b) => b.pdfUrl === pdfRequest.url);
  const isCurrentPageBookmarked = currentPdfBookmarks.some((b) => b.pageNumber === currentPage);

  const handleToggleBookmarkPage = async (noteText?: string) => {
    if (savingBookmark) return;
    setSavingBookmark(true);
    try {
      const existing = currentPdfBookmarks.find((b) => b.pageNumber === currentPage);
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (existing && !noteText) {
        if (token) {
          const res = await fetch(`/api/bookmarks/${encodeURIComponent(existing.bookmarkId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await res.json().catch(() => ({}));
          if (data?.success && Array.isArray(data.bookmarks)) {
            setBookmarks(data.bookmarks);
            localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(data.bookmarks));
            return;
          }
        }
        const next = bookmarks.filter((b) => b.bookmarkId !== existing.bookmarkId);
        setBookmarks(next);
        localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(next));
        return;
      }

      if (token) {
        const res = await fetch('/api/bookmarks', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            pdfUrl: pdfRequest.url,
            pdfTitle: title,
            pageNumber: currentPage,
            note: (noteText ?? bookmarkNote).trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (data?.success && Array.isArray(data.bookmarks)) {
          setBookmarks(data.bookmarks);
          localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(data.bookmarks));
          setBookmarkNote('');
          return;
        }
      }

      const localItem: PdfBookmarkItem = {
        bookmarkId: `local_bm_${Date.now()}`,
        userId: auth.currentUser?.uid || 'local',
        pdfUrl: pdfRequest.url,
        pdfTitle: title,
        pageNumber: currentPage,
        note: (noteText ?? bookmarkNote).trim(),
        createdAt: Date.now(),
      };
      const next = [
        localItem,
        ...bookmarks.filter((b) => !(b.pdfUrl === pdfRequest.url && b.pageNumber === currentPage)),
      ];
      setBookmarks(next);
      localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(next));
      setBookmarkNote('');
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleDeleteBookmark = async (bookmarkId: string) => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) {
      const res = await fetch(`/api/bookmarks/${encodeURIComponent(bookmarkId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (data?.success && Array.isArray(data.bookmarks)) {
        setBookmarks(data.bookmarks);
        localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(data.bookmarks));
        return;
      }
    }
    const next = bookmarks.filter((b) => b.bookmarkId !== bookmarkId);
    setBookmarks(next);
    localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify(next));
  };

  const scrollToPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(numPages || 1, pageNum));
    const target = pageRefs.current[clamped];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setCurrentPage(clamped);
    }
  };

  const handlePageInputCommit = () => {
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && numPages > 0) {
      scrollToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleExplicitDownload = async () => {
    setDownloading(true);
    try {
      await downloadPdfFile(pdfRequest.url, title, pdfRequest.ref);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2500);
    } catch {
      // ignore
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex h-[100dvh] w-full flex-col bg-[#202124] text-[#e8eaed] select-none">
      {/* Google Drive Style Top App Bar */}
      <header className="flex h-14 sm:h-15 shrink-0 items-center justify-between gap-2 border-b border-[#3c4043] bg-[#292a2d] px-2.5 sm:px-4 shadow-sm">
        {/* Left: Back arrow + Drive Red PDF / Image Icon + Title */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setPdfRequest(null)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 transition"
            aria-label="Close Viewer"
            title="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-sans text-[9px] font-black tracking-tight text-white shadow-sm ${
              viewerMode === 'image' ? 'bg-[#1a73e8]' : 'bg-[#ea4335]'
            }`}
          >
            {viewerMode === 'image' ? <ImageIcon className="h-4 w-4" /> : 'PDF'}
          </div>

          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-[#e8eaed] truncate">
              {title}
            </h3>
            <p className="text-[11px] text-[#9aa0a6] tabular-nums truncate">
              {loading
                ? 'Loading file in Google Drive Reader...'
                : viewerMode === 'image'
                ? 'Image Preview'
                : viewerMode === 'iframe'
                ? 'Built-in Document Frame'
                : numPages > 0
                ? `${currentPage} / ${numPages} pages`
                : 'Document Preview'}
            </p>
          </div>
        </div>

        {/* Right: Drive Toolbar Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Page Thumbnails Sidebar Toggle (PDF mode) */}
          {viewerMode === 'pdf' && numPages > 1 && (
            <button
              type="button"
              onClick={() => setShowThumbnailsDrawer((p) => !p)}
              className={`flex h-9 w-9 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition ${
                showThumbnailsDrawer
                  ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                  : 'text-[#e8eaed] hover:bg-white/10'
              }`}
              title="Toggle Page Thumbnails"
            >
              <PanelLeft className="h-4 w-4" />
              <span className="hidden xl:inline">Pages</span>
            </button>
          )}

          {/* Fit Width / Fit Page */}
          {viewerMode === 'pdf' && (
            <button
              type="button"
              onClick={() => {
                setFitMode((m) => (m === 'width' ? 'page' : 'width'));
                setZoom(1);
              }}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 transition"
              title={fitMode === 'width' ? 'Fit to Page' : 'Fit to Width'}
            >
              {fitMode === 'width' ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          )}

          {/* Rotate 90deg */}
          {viewerMode !== 'iframe' && (
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 transition"
              title="Rotate 90°"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          )}

          {/* Bookmark Page (PDF mode) */}
          {viewerMode === 'pdf' && (
            <button
              type="button"
              disabled={savingBookmark || loading}
              onClick={() => void handleToggleBookmarkPage()}
              className={`flex h-9 w-9 sm:w-auto sm:px-2.5 items-center justify-center gap-1 rounded-full text-xs font-medium transition ${
                isCurrentPageBookmarked
                  ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                  : 'text-[#e8eaed] hover:bg-white/10'
              }`}
              title={isCurrentPageBookmarked ? `Page ${currentPage} Bookmarked` : `Bookmark Page ${currentPage}`}
            >
              <Bookmark className={`h-4 w-4 ${isCurrentPageBookmarked ? 'fill-current' : ''}`} />
              {currentPdfBookmarks.length > 0 && (
                <span className="hidden lg:inline font-mono text-[11px]">
                  {currentPdfBookmarks.length}
                </span>
              )}
            </button>
          )}

          {/* Bookmarks Drawer */}
          {viewerMode === 'pdf' && (
            <button
              type="button"
              onClick={() => setShowBookmarksDrawer((prev) => !prev)}
              className={`hidden md:flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition ${
                showBookmarksDrawer
                  ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                  : 'text-[#e8eaed] hover:bg-white/10'
              }`}
              title="Saved Bookmarks"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Notes ({currentPdfBookmarks.length})</span>
            </button>
          )}

          {/* Night / Day Paper Mode */}
          {viewerMode !== 'iframe' && (
            <button
              type="button"
              onClick={() => setNightMode((prev) => !prev)}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                nightMode
                  ? 'bg-amber-400/20 text-amber-300'
                  : 'text-[#e8eaed] hover:bg-white/10'
              }`}
              title={nightMode ? 'Day Paper Mode' : 'Dark Reading Mode'}
            >
              {nightMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}

          {/* Toggle Native Browser Frame / Open External */}
          <a
            href={proxyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 transition"
            title="Open File in New Tab"
            aria-label="Open File in New Tab"
          >
            <ExternalLink className="h-4 w-4" />
          </a>

          {/* Google Drive Blue Download Action */}
          <button
            type="button"
            disabled={downloading}
            onClick={handleExplicitDownload}
            className="flex h-9 items-center gap-1.5 rounded-full bg-[#8ab4f8] px-3 sm:px-4 text-xs font-bold text-[#202124] shadow hover:bg-[#aecbfa] disabled:opacity-60 transition whitespace-nowrap"
            title="Download File"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : downloaded ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{downloaded ? 'Saved' : 'Download'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPdfRequest(null)}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[#9aa0a6] hover:bg-white/10 hover:text-white transition"
            aria-label="Close"
            title="Close (Esc)"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

      {/* Main Google Drive Reader Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Left: Google Drive Page Thumbnails Strip */}
        {showThumbnailsDrawer && viewerMode === 'pdf' && pdfDoc && numPages > 0 && (
          <aside className="w-40 sm:w-48 shrink-0 overflow-y-auto border-r border-[#3c4043] bg-[#252629] p-2.5 space-y-2">
            <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#9aa0a6]">
              <span>Pages ({numPages})</span>
              <button
                type="button"
                onClick={() => setShowThumbnailsDrawer(false)}
                className="rounded p-0.5 hover:bg-white/10 text-[#e8eaed]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {Array.from({ length: numPages }, (_, idx) => (
              <PdfThumbnailItem
                key={`thumb-${idx + 1}`}
                pdfDoc={pdfDoc}
                pageNumber={idx + 1}
                isActive={currentPage === idx + 1}
                onSelect={(p) => scrollToPage(p)}
              />
            ))}
          </aside>
        )}

        {/* Center: Dark Charcoal Google Drive Canvas */}
        <div
          ref={scrollContainerRef}
          className={`flex-1 overflow-y-auto px-2 sm:px-6 pt-5 pb-24 transition-colors ${
            nightMode ? 'bg-[#131416]' : 'bg-[#202124]'
          }`}
        >
          {loading ? (
            <div className="flex h-full min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-[#bdc1c6]">
              <Loader2 className="h-9 w-9 animate-spin text-[#8ab4f8]" />
              <span>Opening file in Google Drive Reader...</span>
            </div>
          ) : viewerMode === 'iframe' ? (
            <div className="mx-auto h-full min-h-[75dvh] max-w-5xl overflow-hidden rounded-lg border border-[#3c4043] bg-white shadow-2xl">
              <iframe
                src={proxyUrl}
                title={title}
                className="h-full w-full min-h-[75dvh] border-0"
              />
            </div>
          ) : viewerMode === 'image' && imageObjectUrl ? (
            <div className="flex min-h-full items-center justify-center p-2 sm:p-6">
              <img
                src={imageObjectUrl}
                alt={title}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                }}
                className={`max-h-[82dvh] w-auto max-w-full rounded shadow-2xl transition-transform duration-200 ${
                  nightMode ? 'invert hue-rotate-180 contrast-95' : ''
                }`}
              />
            </div>
          ) : error ? (
            <div className="mx-auto max-w-md rounded-2xl border border-[#3c4043] bg-[#292a2d] p-6 text-center space-y-3.5 mt-10 shadow-2xl">
              <AlertCircle className="h-9 w-9 text-[#8ab4f8] mx-auto" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#e8eaed]">Could not preview in HD canvas</h4>
                <p className="text-xs text-[#9aa0a6]">{error}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void loadPdfDocument(pdfRequest.url, title)}
                  className="flex items-center gap-1.5 rounded-full bg-[#8ab4f8] px-4 py-2 text-xs font-bold text-[#202124] hover:bg-[#aecbfa] transition"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setViewerMode('iframe');
                  }}
                  className="rounded-full border border-[#5f6368] bg-white/5 px-4 py-2 text-xs font-bold text-[#e8eaed] hover:bg-white/10 transition"
                >
                  Open Built-in Frame
                </button>
                <button
                  type="button"
                  onClick={handleExplicitDownload}
                  className="rounded-full border border-[#5f6368] bg-white/5 px-4 py-2 text-xs font-bold text-[#e8eaed] hover:bg-white/10 transition"
                >
                  Download
                </button>
              </div>
            </div>
          ) : pdfDoc && numPages > 0 ? (
            <div className="space-y-5">
              {Array.from({ length: numPages }, (_, idx) => {
                const pNum = idx + 1;
                return (
                  <div
                    key={`${pdfRequest.url}-p-${pNum}`}
                    data-page={pNum}
                    ref={(el) => {
                      pageRefs.current[pNum] = el;
                    }}
                  >
                    <PdfPageCanvas
                      pdfDoc={pdfDoc}
                      pageNumber={pNum}
                      scale={zoom}
                      rotation={rotation}
                      fitMode={fitMode}
                      containerWidth={containerSize.w}
                      containerHeight={containerSize.h}
                      nightMode={nightMode}
                      scrollRoot={scrollContainerRef.current}
                    />
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Right: Saved Page Bookmarks Drawer (Google Drive Info Panel Style) */}
        {showBookmarksDrawer && viewerMode === 'pdf' && (
          <aside className="w-72 sm:w-80 shrink-0 border-l border-[#3c4043] bg-[#292a2d] p-4 flex flex-col gap-3 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#3c4043] pb-2.5">
              <h4 className="text-sm font-bold text-[#e8eaed] flex items-center gap-1.5">
                <Bookmark className="h-4 w-4 text-[#8ab4f8]" />
                <span>Bookmarked Pages</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowBookmarksDrawer(false)}
                className="rounded-full p-1 text-[#9aa0a6] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-[#3c4043] bg-[#202124] p-3">
              <div className="text-[11px] font-bold text-[#8ab4f8]">
                Save Page {currentPage} Note
              </div>
              <input
                type="text"
                value={bookmarkNote}
                onChange={(e) => setBookmarkNote(e.target.value)}
                placeholder="Optional note (e.g. Important formula)"
                className="w-full rounded-lg border border-[#3c4043] bg-[#292a2d] px-2.5 py-1.5 text-xs text-[#e8eaed] placeholder-[#9aa0a6] focus:border-[#8ab4f8] focus:outline-none"
              />
              <button
                type="button"
                disabled={savingBookmark}
                onClick={() =>
                  void handleToggleBookmarkPage(bookmarkNote || `Page ${currentPage} highlight`)
                }
                className="w-full rounded-full bg-[#8ab4f8] hover:bg-[#aecbfa] py-1.5 text-xs font-bold text-[#202124] transition"
              >
                {savingBookmark ? 'Saving...' : `Bookmark Page ${currentPage}`}
              </button>
            </div>

            <div className="space-y-2">
              {currentPdfBookmarks.length === 0 ? (
                <p className="text-xs text-[#9aa0a6] py-4 text-center">
                  No pages bookmarked in this PDF yet.
                </p>
              ) : (
                currentPdfBookmarks.map((bm) => (
                  <div
                    key={bm.bookmarkId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#3c4043] bg-[#202124] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        scrollToPage(bm.pageNumber);
                        setShowBookmarksDrawer(false);
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="font-mono text-xs font-bold text-[#8ab4f8] tabular-nums">
                        Page {bm.pageNumber}
                      </div>
                      {bm.note && (
                        <div className="text-[11px] text-[#bdc1c6] truncate">{bm.note}</div>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBookmark(bm.bookmarkId)}
                      className="rounded-lg p-1.5 text-[#9aa0a6] hover:text-rose-400"
                      title="Remove Bookmark"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* Google Drive Iconic Floating Bottom Pill Control */}
        {!loading && !error && viewerMode !== 'iframe' && (
          <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 sm:gap-2 rounded-full border border-white/15 bg-[#292a2d]/95 px-2.5 sm:px-3.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.65)] backdrop-blur-md">
            {viewerMode === 'pdf' && numPages > 0 && (
              <>
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => scrollToPage(currentPage - 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 disabled:opacity-35 transition"
                  title="Previous Page"
                  aria-label="Previous Page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1 font-mono text-xs tabular-nums text-[#e8eaed]">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
                    onBlur={handlePageInputCommit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handlePageInputCommit();
                    }}
                    aria-label="Jump to page"
                    className="w-8 rounded bg-[#202124] border border-[#5f6368] px-1 py-0.5 text-center text-xs font-bold text-[#e8eaed] focus:border-[#8ab4f8] focus:outline-none"
                  />
                  <span className="text-[#9aa0a6]">/ {numPages}</span>
                </div>

                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => scrollToPage(currentPage + 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 disabled:opacity-35 transition"
                  title="Next Page"
                  aria-label="Next Page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <span className="mx-0.5 h-4 w-px bg-[#5f6368]" />
              </>
            )}

            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 transition"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setFitMode('width');
              }}
              className="px-1.5 font-mono text-xs font-bold text-[#8ab4f8] hover:text-white tabular-nums transition"
              title="Reset to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#e8eaed] hover:bg-white/10 transition"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
