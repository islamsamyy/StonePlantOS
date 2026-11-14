"use client";

import { useState, useRef, type ChangeEvent, type DragEvent } from "react";

export interface HardwarePreset {
  id: string;
  name: string;
  format: string;
  extension: string;
}

const HARDWARE_PRESETS: HardwarePreset[] = [
  {
    id: "df2000",
    name: "DF2000 Saw CSV",
    format: "Dardani / Pedrini v2.1",
    extension: ".csv",
  },
  {
    id: "gm72",
    name: "Gaspari Menotti GM72",
    format: "DAT / Flat ASCII",
    extension: ".dat",
  },
  {
    id: "breton",
    name: "Breton Smart-Cut",
    format: "XML / CSV Sensor Bus",
    extension: ".xml",
  },
  {
    id: "mqtt",
    name: "MQTT Historian",
    format: "JSON Time-Series Chunk",
    extension: ".json",
  },
];

interface DropzoneAreaProps {
  onFileSelect?: (file: { name: string; size: string; preset: string }) => void;
  onToast?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function DropzoneArea({ onFileSelect, onToast }: DropzoneAreaProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<string>("df2000");
  const [currentFile, setCurrentFile] = useState<{
    name: string;
    size: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const processFile = (file: File) => {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    const sizeFormatted = `${sizeMb} MB`;
    setCurrentFile({ name: file.name, size: sizeFormatted });

    if (onFileSelect) {
      onFileSelect({
        name: file.name,
        size: sizeFormatted,
        preset: selectedPreset,
      });
    }

    if (onToast) {
      onToast(`Ingesting ${file.name} (${sizeFormatted})...`, "sync", false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="xl:col-span-5 bg-surface-container rounded-xl p-space-lg flex flex-col justify-between relative overflow-hidden group border border-outline-variant/40">
      {/* Ambient background glow */}
      <div className="absolute -right-16 -top-16 w-56 h-56 bg-secondary/5 rounded-full blur-3xl pointer-events-none" />

      <div>
        {/* Step Indicator Header */}
        <div className="flex items-center justify-between pb-space-sm border-b border-outline-variant/30">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline flex items-center gap-1.5 font-mono">
            <span className="material-symbols-outlined text-[15px] text-secondary">
              cloud_upload
            </span>
            STEP 1: INGEST ARTIFACT
          </span>
          <span className="font-data-metric text-[11px] text-outline font-mono">
            MAX CHUNK 128MB
          </span>
        </div>

        {/* Drag and Drop Active Target Area */}
        <div
          id="dropzoneContainer"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleBrowseClick}
          className={`mt-space-sm rounded-xl p-space-xl flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 border-2 border-dashed ${
            isDragging
              ? "bg-surface-container-high border-secondary scale-[1.01]"
              : "bg-surface-container-lowest/80 border-outline-variant/50 hover:bg-surface-container-lowest hover:border-secondary/60"
          }`}
        >
          <input
            ref={fileInputRef}
            accept=".csv,.dat,.json,.xml,.zip"
            className="hidden"
            id="fileInput"
            type="file"
            onChange={handleFileInputChange}
          />

          <div className="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-secondary group-hover:scale-105 transition-transform duration-200 shadow-md border border-outline-variant/40">
            <span className="material-symbols-outlined text-[30px]">
              file_upload
            </span>
          </div>

          <h3 className="font-headline-sm text-headline-sm text-on-surface mt-space-md">
            Drop CNC / Multi-Wire Saw Log
          </h3>
          <p className="font-body-sm text-body-sm text-outline max-w-xs mt-1">
            Accepts raw daily machine exports, PLC dumps, or batched zip archives
          </p>

          {currentFile && (
            <div className="mt-space-sm px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/30 flex items-center gap-2 text-secondary font-mono text-xs">
              <span className="material-symbols-outlined text-[16px]">
                description
              </span>
              <span className="truncate max-w-[220px] font-semibold">
                {currentFile.name}
              </span>
              <span className="text-outline">({currentFile.size})</span>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleBrowseClick();
            }}
            className="mt-space-md px-space-md py-2 bg-secondary text-on-secondary rounded font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-2 hover:bg-secondary-fixed shadow-sm transition-colors font-mono font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">
              folder_open
            </span>
            Browse Local Drives
          </button>
        </div>
      </div>

      {/* Format Compatibility Matrix */}
      <div className="mt-space-md pt-space-sm space-y-space-xs border-t border-outline-variant/30">
        <div className="font-label-sm text-[10px] text-outline uppercase tracking-widest font-mono">
          Supported Hardware Pre-sets
        </div>
        <div className="grid grid-cols-2 gap-space-xs">
          {HARDWARE_PRESETS.map((preset) => {
            const isSelected = selectedPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSelectedPreset(preset.id);
                  if (onToast) {
                    onToast(
                      `Switched parser schema to ${preset.name}`,
                      "tune",
                      false
                    );
                  }
                }}
                className={`text-left rounded p-2 flex items-center gap-2 transition-all border ${
                  isSelected
                    ? "bg-surface-container-high border-secondary/60 ring-1 ring-secondary/20"
                    : "bg-surface-container-low border-transparent hover:bg-surface-container-high/60"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-tertiary shrink-0 animate-pulse" />
                <div className="min-w-0">
                  <div className="font-label-md text-label-md text-on-surface truncate">
                    {preset.name}
                  </div>
                  <div className="font-data-metric text-[10px] text-outline font-mono truncate">
                    {preset.format}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
