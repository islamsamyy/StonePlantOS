"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { useToast } from "@/app/components/ToastProvider";
import {
  OFFLINE_QUEUE_EVENT,
  listOfflineMutations,
  removeOfflineMutation,
  syncOfflineQueue,
  type QueuedOfflineMutation,
} from "@/lib/offline-queue";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const INSTALL_DISMISS_KEY = "wirecut:pwa-install-dismissed:v1";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

function detectIosNonStandalone(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return !isStandalone;
}

export default function PwaOfflineManager() {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );

  const [pendingItems, setPendingItems] = useState<QueuedOfflineMutation[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosChip, setShowIosChip] = useState(false);
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  const prevOnlineRef = useRef<boolean>(true);

  const refreshQueue = useCallback(async () => {
    try {
      const items = await listOfflineMutations();
      setPendingItems(items);
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const runSync = useCallback(
    async (silentIfEmpty = true) => {
      setSyncing(true);
      try {
        const report = await syncOfflineQueue();
        await refreshQueue();
        if (report.synced > 0) {
          pushToast(
            l(
              `Synced ${report.synced} offline record(s) to server.`,
              `تمت مزامنة ${report.synced} سجل محفوظ أوفلاين مع السيرفر.`
            ),
            "success"
          );
          router.refresh();
        } else if (!silentIfEmpty && report.failed > 0) {
          pushToast(
            l(
              `Could not sync ${report.failed} record(s). Will retry automatically.`,
              `تعذر مزامنة ${report.failed} سجل. سيتم إعادة المحاولة تلقائياً.`
            ),
            "error"
          );
        }
      } finally {
        setSyncing(false);
      }
    },
    [l, pushToast, refreshQueue, router]
  );

  // Register Service Worker, listen to offline queue updates & install prompt
  useEffect(() => {
    const hadController =
      "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (!hadController) return;
      try {
        if (window.sessionStorage.getItem("wirecut:sw-reloaded-v3") === "1") {
          return;
        }
        window.sessionStorage.setItem("wirecut:sw-reloaded-v3", "1");
      } catch {
        // Ignore storage errors
      }
      window.location.reload();
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        onControllerChange
      );
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {
          // Ignore registration failures on unsupported environments
        });
    }

    // Load initial queue & install banner preference asynchronously
    Promise.resolve().then(() => {
      refreshQueue();
      try {
        const dismissed = window.localStorage.getItem(INSTALL_DISMISS_KEY) === "1";
        setDismissedInstall(dismissed);
        if (!dismissed && detectIosNonStandalone()) {
          setShowIosChip(true);
        }
      } catch {
        // Ignore storage errors
      }
    });

    const onQueueChanged = () => {
      refreshQueue();
    };
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosChip(false);
      pushToast(
        l(
          "WireCut OS app installed on your device!",
          "تم تثبيت تطبيق WireCut OS على جهازك بنجاح!"
        ),
        "success"
      );
    };

    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onControllerChange
        );
      }
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [l, pushToast, refreshQueue]);

  // Auto-sync when connectivity returns or periodically while online with pending items
  useEffect(() => {
    const cameBackOnline = !prevOnlineRef.current && isOnline;
    prevOnlineRef.current = isOnline;

    if (cameBackOnline) {
      Promise.resolve().then(() => runSync(true));
    }
  }, [isOnline, runSync]);

  useEffect(() => {
    if (!isOnline || pendingItems.length === 0) return;
    const timer = window.setInterval(() => {
      runSync(true);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [isOnline, pendingItems.length, runSync]);

  async function handleAndroidInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  function handleDismissInstall() {
    setDismissedInstall(true);
    setShowIosChip(false);
    setDeferredPrompt(null);
    try {
      window.localStorage.setItem(INSTALL_DISMISS_KEY, "1");
    } catch {
      // Ignore
    }
  }

  async function handleRemovePending(clientId: string) {
    await removeOfflineMutation(clientId);
    await refreshQueue();
  }

  const showInstallBanner =
    !dismissedInstall && (deferredPrompt !== null || showIosChip);
  const showStatusBanner = !isOnline || pendingItems.length > 0;

  if (!showStatusBanner && !showInstallBanner && !iosModalOpen) {
    return null;
  }

  return (
    <div className="px-3 sm:px-space-lg pt-3 max-w-[1720px] mx-auto w-full space-y-2">
      {/* Offline / Pending Sync Status Bar */}
      {showStatusBanner && (
        <div
          className={`rounded-xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs ${
            !isOnline
              ? "bg-warning/15 border-warning/40 text-warning"
              : "bg-secondary/10 border-secondary/30 text-on-surface"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] shrink-0">
              {!isOnline ? "wifi_off" : syncing ? "sync" : "cloud_upload"}
            </span>
            <div className="min-w-0">
              {!isOnline ? (
                <span className="font-semibold">
                  {l(
                    "Offline Mode — Shift handovers, downtime reasons & groove rows save locally and auto-sync when Wi-Fi returns.",
                    "وضع عدم الاتصال — يتم حفظ تسليم الورديات وأسباب التوقف وسجل الجروف محلياً وسيتم الرفع تلقائياً فور عودة الواي فاي."
                  )}
                </span>
              ) : (
                <span className="font-semibold">
                  {l(
                    `${pendingItems.length} offline record(s) ready to sync to server.`,
                    `يوجد ${pendingItems.length} سجل محفوظ أوفلاين جاهز للمزامنة مع السيرفر.`
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pendingItems.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setDrawerOpen((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant/60 text-on-surface text-[11px] font-semibold cursor-pointer hover:border-secondary"
                >
                  {l(
                    `Queue (${pendingItems.length})`,
                    `قائمة الانتظار (${pendingItems.length})`
                  )}
                </button>
                {isOnline && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => runSync(false)}
                    className="px-3 py-1 rounded-lg bg-secondary text-on-secondary text-[11px] font-bold uppercase cursor-pointer hover:bg-secondary-fixed disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      sync
                    </span>
                    {syncing
                      ? l("Syncing...", "جارٍ المزامنة...")
                      : l("Sync Now", "مزامنة الآن")}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Expandable Pending Offline Queue List */}
      {drawerOpen && pendingItems.length > 0 && (
        <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-on-surface">
              {l(
                "Pending Offline Records (Stored on this Device)",
                "السجلات المحفوظة محلياً على هذا الجهاز"
              )}
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="text-outline hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">
                close
              </span>
            </button>
          </div>
          <div className="divide-y divide-outline-variant/30">
            {pendingItems.map((item) => (
              <div
                key={item.clientId}
                className="py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-on-surface">
                    {item.summary}
                  </div>
                  <div className="font-mono text-[10px] text-outline" dir="ltr">
                    {item.createdAt.replace("T", " ").slice(0, 19)} ·{" "}
                    {item.type}
                  </div>
                  {item.lastError && (
                    <div className="text-[11px] text-error mt-0.5">
                      {item.lastError}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemovePending(item.clientId)}
                  className="px-2 py-0.5 rounded bg-error/10 border border-error/30 text-error text-[10px] font-semibold hover:bg-error/20 cursor-pointer"
                >
                  {l("Discard", "حذف")}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Install App Banner (Android native prompt or iPhone Safari guide) */}
      {showInstallBanner && (
        <div className="rounded-xl px-4 py-2 bg-surface-container border border-secondary/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[18px] text-secondary">
              install_mobile
            </span>
            <span className="text-on-surface font-medium">
              {l(
                "Install WireCut OS on your phone or tablet for full-screen shop-floor access & offline mode.",
                "ثبّت تطبيق WireCut OS على موبايلك أو التابلت للعمل بشاشة كاملة وحفظ السجلات حتى بدون إنترنت."
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {deferredPrompt ? (
              <button
                type="button"
                onClick={handleAndroidInstall}
                className="px-3 py-1 rounded-lg bg-secondary text-on-secondary text-[11px] font-bold uppercase hover:bg-secondary-fixed cursor-pointer inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">
                  download
                </span>
                {l("Install App", "تثبيت التطبيق")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIosModalOpen(true)}
                className="px-3 py-1 rounded-lg bg-secondary text-on-secondary text-[11px] font-bold hover:bg-secondary-fixed cursor-pointer inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">
                  ios_share
                </span>
                {l("How to Install on iPhone", "طريقة التثبيت على الآيفون")}
              </button>
            )}
            <button
              type="button"
              onClick={handleDismissInstall}
              className="p-1 rounded hover:bg-surface-container-high text-outline hover:text-on-surface cursor-pointer"
              aria-label={l("Dismiss install banner", "إغلاق")}
            >
              <span className="material-symbols-outlined text-[16px]">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {/* iPhone / iPad Safari Installation Guide Modal */}
      {iosModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIosModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/50">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[22px]">
                  phone_iphone
                </span>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  {l(
                    "Install WireCut OS on iPhone / iPad",
                    "تثبيت WireCut OS على الآيفون والآيباد"
                  )}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container-high text-outline cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <ol className="space-y-3 text-xs text-on-surface">
              <li className="flex items-start gap-2.5 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                <span className="w-6 h-6 rounded-full bg-secondary/15 text-secondary font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <div className="font-semibold">
                    {l(
                      "Open this link in Safari",
                      "افتح هذا الرابط في متصفح Safari"
                    )}
                  </div>
                  <div className="text-outline mt-0.5">
                    {l(
                      "Tap the Share button (square with upward arrow) at the bottom of Safari.",
                      "اضغط على زر المشاركة (المربع الذي يخرج منه سهم لأعلى ⬆️) أسفل شاشة Safari."
                    )}
                  </div>
                </div>
              </li>

              <li className="flex items-start gap-2.5 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                <span className="w-6 h-6 rounded-full bg-secondary/15 text-secondary font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <div className="font-semibold">
                    {l(
                      'Select "Add to Home Screen"',
                      'اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen)'
                    )}
                  </div>
                  <div className="text-outline mt-0.5">
                    {l(
                      "Scroll down the share sheet and tap Add to Home Screen.",
                      "مرّر القائمة للأسفل واضغط على إضافة إلى الشاشة الرئيسية."
                    )}
                  </div>
                </div>
              </li>

              <li className="flex items-start gap-2.5 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                <span className="w-6 h-6 rounded-full bg-tertiary/15 text-tertiary font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <div className="font-semibold">
                    {l('Tap "Add" to finish', 'اضغط "إضافة" (Add)')}
                  </div>
                  <div className="text-outline mt-0.5">
                    {l(
                      "WireCut OS will appear on your Home Screen and run full-screen with offline sync.",
                      "سيظهر تطبيق WireCut OS بأيقونته على الشاشة الرئيسية ويعمل بشاشة كاملة مع دعم الحفظ الأوفلاين."
                    )}
                  </div>
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setIosModalOpen(false)}
              className="w-full py-2 rounded-lg bg-secondary text-on-secondary text-xs font-bold cursor-pointer hover:bg-secondary-fixed"
            >
              {l("Got It", "حسناً")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
