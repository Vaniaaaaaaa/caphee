import React, { useEffect, useRef, useState } from "react";
import { Upload, Shuffle, Download, RefreshCw, Type, Move, Database, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";

const DEFAULT_SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQB-V9oq6shGkDwI-zqzK8NiL5CDCfW__kxxywep7TEIwTIra7JWNIJHI53vtlTalET2n7G5XxVsC76/pub?output=csv";

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current);
  return result.map((item) => item.trim());
}

function parseCSV(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) return [];

  const headers = parseCSVLine(lines[0]).map((h) => h.replace(/^"|"$/g, ""));
  const captionIndex = headers.findIndex((col) => col === "caption_text");

  if (captionIndex === -1) return [];

  return lines
    .slice(1)
    .map((line) => parseCSVLine(line)[captionIndex] || "")
    .map((value) => value.replace(/^"|"$/g, "").trim())
    .filter(Boolean);
}

function getRandomIndex(total, lastIndex) {
  if (total <= 1) return 0;
  let next = Math.floor(Math.random() * total);
  while (next === lastIndex) {
    next = Math.floor(Math.random() * total);
  }
  return next;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";

  if (words.length === 1) {
    let current = "";
    for (const char of text) {
      const test = current + char;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = char;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  for (let n = 0; n < words.length; n += 1) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const testWidth = ctx.measureText(testLine).width;
    if (testWidth > maxWidth && n > 0) {
      lines.push(line);
      line = words[n];
    } else {
      line = testLine;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildGoogleSheetCsvUrl(url) {
  try {
    if (url.includes("output=csv")) return url;
    if (url.includes("pubhtml")) return url.replace("pubhtml", "pub?output=csv");

    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const spreadsheetId = match?.[1];
    const gid = parsed.searchParams.get("gid") || parsed.hash.replace("#gid=", "") || "0";

    if (!spreadsheetId) return "";

    return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&gid=${gid}`;
  } catch {
    return "";
  }
}

export default function CaptionRouletteDemo() {
  const [imageSrc, setImageSrc] = useState(null);
  const [captions, setCaptions] = useState([]);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_SHEET_URL);
  const [sheetUpdatedAt, setSheetUpdatedAt] = useState("ยังไม่ได้ดึงข้อมูล");
  const [captionIndex, setCaptionIndex] = useState(0);
  const [caption, setCaption] = useState("");
  const [fontSize, setFontSize] = useState(34);
  const [position, setPosition] = useState({ x: 50, y: 80 });
  const [dragging, setDragging] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [loadingSheet, setLoadingSheet] = useState(false);
  const containerRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!captions.length) {
      setCaption("");
      setCaptionIndex(0);
      return;
    }
    const first = getRandomIndex(captions.length, -1);
    setCaptionIndex(first);
    setCaption(captions[first]);
  }, [captions]);

  const canWork = !!imageSrc && captions.length > 0 && !!caption;

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(String(reader.result));
      setPosition({ x: 50, y: 80 });
    };
    reader.readAsDataURL(file);
  };

  const fetchCaptionsFromSheet = async () => {
    // ป้องกัน cache และ behavior แปลกๆ ของ browser
    const csvUrl = buildGoogleSheetCsvUrl(sheetUrl) + "&t=" + Date.now();
    

    if (!csvUrl) {
      setSheetError("ลิงก์ Google Sheets ไม่ถูกต้อง");
      return;
    }

    try {
      setLoadingSheet(true);
      setSheetError("");

      const response = await fetch(csvUrl, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("โหลดไฟล์ไม่สำเร็จ");
      }

      const text = await response.text();
      const parsed = parseCSV(text);

      if (!parsed.length) {
        throw new Error("ไม่พบข้อมูลในคอลัมน์ caption_text");
      }

      setCaptions(parsed);
      setSheetUpdatedAt(new Date().toLocaleString("th-TH"));
    } catch {
      setCaptions([]);
      setCaption("");
      setSheetError("ดึงข้อมูลจาก Google Sheets ไม่สำเร็จ กรุณาตรวจว่าลิงก์เป็น CSV publish จริง และมีคอลัมน์ caption_text");
    } finally {
      setLoadingSheet(false);
    }
  };

  // ❗ ปิด auto fetch ตอนเปิดหน้า เพื่อลด popup/permission issue
  useEffect(() => {
    // user ต้องกดโหลดเองเท่านั้น
  }, []);

  const clearSheetData = () => {
    setCaptions([]);
    setCaption("");
    setCaptionIndex(0);
    setSheetError("");
    setSheetUpdatedAt("ยังไม่ได้ดึงข้อมูล");
  };

  const randomizeCaption = () => {
    if (!captions.length) return;
    const next = getRandomIndex(captions.length, captionIndex);
    setCaptionIndex(next);
    setCaption(captions[next]);
  };

  const onPointerMove = (clientX, clientY) => {
    const box = containerRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((clientX - box.left) / box.width) * 100;
    const y = ((clientY - box.top) / box.height) * 100;
    setPosition({
      x: Math.max(8, Math.min(92, x)),
      y: Math.max(8, Math.min(92, y)),
    });
  };

  const startDrag = (e) => {
    e.preventDefault();
    setDragging(true);
  };

  useEffect(() => {
    const handleMove = (e) => {
      if (!dragging) return;
      if ("touches" in e && e.touches[0]) {
        onPointerMove(e.touches[0].clientX, e.touches[0].clientY);
      } else {
        onPointerMove(e.clientX, e.clientY);
      }
    };

    const stopDrag = () => setDragging(false);

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", stopDrag);
    window.addEventListener("touchmove", handleMove, { passive: false });
    window.addEventListener("touchend", stopDrag);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", stopDrag);
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("touchend", stopDrag);
    };
  }, [dragging]);

  const downloadImage = () => {
    if (!imageSrc || !caption) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(img, 0, 0);

      const scaledFont = Math.max(28, Math.round((fontSize / 100) * img.width));
      ctx.font = `700 ${scaledFont}px Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const maxWidth = img.width * 0.8;
      const lines = wrapText(ctx, caption, maxWidth);
      const lineHeight = scaledFont * 1.25;
      const centerX = (position.x / 100) * img.width;
      const centerY = (position.y / 100) * img.height;
      const blockHeight = (lines.length - 1) * lineHeight;

      lines.forEach((line, index) => {
        const y = centerY - blockHeight / 2 + index * lineHeight;
        ctx.strokeStyle = "rgba(0,0,0,0.65)";
        ctx.lineWidth = Math.max(8, scaledFont * 0.12);
        ctx.lineJoin = "round";
        ctx.strokeText(line, centerX, y);
        ctx.fillStyle = "white";
        ctx.fillText(line, centerX, y);
      });

      const link = document.createElement("a");
      link.download = "caption-roulette.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = imageSrc;
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <Card className="rounded-3xl border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl font-bold">Caption Roulette Demo</CardTitle>
            <p className="text-sm text-slate-500">เว็บจะดึงแคปชั่นจาก Google Sheets ลิงก์นี้โดยตรง เพื่อให้คุณอัปเดตแคปชั่นที่เดียว</p>
          </CardHeader>
          <CardContent>
            <div
              ref={containerRef}
              className="relative flex min-h-[460px] items-center justify-center overflow-hidden rounded-3xl border border-dashed border-slate-300 bg-white"
            >
              {imageSrc ? (
                <>
                  <img src={imageSrc} alt="uploaded" className="max-h-[70vh] w-full object-contain" />
                  {!!caption && (
                    <div
                      className={`absolute max-w-[78%] cursor-grab select-none text-center font-bold leading-tight text-white drop-shadow-[0_3px_8px_rgba(0,0,0,0.9)] ${dragging ? "cursor-grabbing" : ""}`}
                      style={{
                        left: `${position.x}%`,
                        top: `${position.y}%`,
                        transform: "translate(-50%, -50%)",
                        fontSize: `${fontSize}px`,
                        textShadow: "0 2px 10px rgba(0,0,0,0.95)",
                      }}
                      onMouseDown={startDrag}
                      onTouchStart={startDrag}
                    >
                      {caption}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-4 px-6 text-center text-slate-500">
                  <Upload className="h-12 w-12" />
                  <div>
                    <p className="text-lg font-semibold text-slate-700">อัปโหลดรูปเพื่อเริ่มใช้งาน</p>
                    <p className="text-sm">จากนั้นค่อยสุ่มแคปชั่น ลากตำแหน่ง และดาวน์โหลดรูป</p>
                  </div>
                  <Button onClick={() => fileInputRef.current?.click()} className="rounded-2xl px-6">
                    เลือกรูป
                  </Button>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-lg font-bold">ฐานข้อมูลแคปชั่น</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Google Sheets CSV link</label>
                <Input value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} />
              </div>

              <Button onClick={fetchCaptionsFromSheet} className="w-full justify-start gap-2 rounded-2xl" disabled={loadingSheet}>
                <LinkIcon className="h-4 w-4" /> {loadingSheet ? "กำลังดึงข้อมูล..." : "ดึงแคปชั่นจาก Google Sheets"}
              </Button>

              <Button onClick={clearSheetData} variant="outline" className="w-full rounded-2xl">
                ล้างข้อมูลแคปชั่น
              </Button>

              <div className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-700">
                <div className="mb-2 flex items-center gap-2 font-semibold">
                  <Database className="h-4 w-4" />
                  ใช้งานอยู่ {captions.length} แคปชั่น
                </div>
                <p>อัปเดตล่าสุด: {sheetUpdatedAt}</p>
              </div>

              {sheetError ? <p className="text-sm text-red-500">{sheetError}</p> : null}
              <p className="text-xs leading-relaxed text-slate-500">
                ใช้ลิงก์แบบ pub?output=csv และในชีตต้องมีคอลัมน์ชื่อ caption_text ระบบจะเช็กอัปเดตอัตโนมัติทุก 24 ชั่วโมง
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-lg font-bold">ควบคุม</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button onClick={() => fileInputRef.current?.click()} variant="outline" className="w-full justify-start gap-2 rounded-2xl">
                <Upload className="h-4 w-4" /> อัปโหลดรูป
              </Button>
              <Button onClick={randomizeCaption} disabled={!canWork} className="w-full justify-start gap-2 rounded-2xl">
                <Shuffle className="h-4 w-4" /> สุ่มแคปชั่นใหม่
              </Button>
              <Button onClick={() => setPosition({ x: 50, y: 80 })} disabled={!canWork} variant="outline" className="w-full justify-start gap-2 rounded-2xl">
                <RefreshCw className="h-4 w-4" /> รีเซ็ตตำแหน่ง
              </Button>
              <Button onClick={downloadImage} disabled={!canWork} className="w-full justify-start gap-2 rounded-2xl">
                <Download className="h-4 w-4" /> ดาวน์โหลดรูป
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-lg font-bold">ปรับขนาดตัวอักษร</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Type className="h-4 w-4" /> {fontSize}px
              </div>
              <Slider value={[fontSize]} min={20} max={56} step={1} onValueChange={(v) => setFontSize(v[0])} />
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-lg font-bold">แคปชั่นปัจจุบัน</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="rounded-2xl bg-slate-100 p-4 text-base leading-relaxed text-slate-800">
                {caption || "ยังไม่มีแคปชั่น กรุณาดึงข้อมูลจาก Google Sheets ก่อน"}
              </p>
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Move className="h-4 w-4" /> ลากข้อความบนรูปเพื่อเปลี่ยนตำแหน่งได้
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
