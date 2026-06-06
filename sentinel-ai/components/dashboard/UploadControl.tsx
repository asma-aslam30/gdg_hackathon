"use client";

import { useRef, useState, DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { ClassifiedSpike } from "@/lib/types";
import { Loader2, Upload, FileUp } from "lucide-react";

interface UploadControlProps {
  onComplete: (incidents: ClassifiedSpike[]) => void;
}

export default function UploadControl({ onComplete }: UploadControlProps) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFile = (f: File) => setFile(f);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const handleAnalyse = async () => {
    if (!file) return;
    setLoading(true);
    try {
      await api.uploadLogs(file);
      const { incidents } = await api.analyze();

      // Run RCA + impact + fix for all incidents in parallel
      await Promise.all(
        incidents.map(inc =>
          Promise.all([api.rca(inc.spike_id), api.impact(inc.spike_id), api.fix(inc.spike_id)])
        )
      );

      onComplete(incidents);
      toast({ title: "Analysis complete", description: `${incidents.length} incident(s) detected.` });
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : "Upload failed";
      toast({ title: "Error", description: detail, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <div
        onDrop={handleDrop}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-md px-4 py-2 cursor-pointer transition-colors text-sm ${
          dragging ? "border-primary bg-accent" : "border-border hover:border-primary/50"
        }`}
      >
        <span className="flex items-center gap-2 text-muted-foreground">
          <FileUp className="h-4 w-4" />
          {file ? file.name : "Drop logs or click to browse"}
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.json,.txt,.log"
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
      />
      <Button onClick={handleAnalyse} disabled={!file || loading} size="sm">
        {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
        {loading ? "Analysing…" : "Analyse"}
      </Button>
    </div>
  );
}
