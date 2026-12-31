// Project Dashboard - Simplified version
import { useState, useEffect, useMemo } from 'react';
import { clsx } from 'clsx';
import { 
  FolderOpen, Plus, Search, Filter, MoreVertical,
  Trash2, Copy, Edit2, Download, Upload, Eye, 
  Calendar, Layers, MapPin, Clock, ChevronRight,
  Star, Share2, Archive, RotateCcw, AlertCircle
} from 'lucide-react';
import { Button } from './Button';
import { Panel, CollapsibleSection } from './Panel';
import { Input } from './Input';
import { useProjectStore } from '../../stores/projectStore';
import { useWorldStore } from '../../stores/worldStore';

export function ProjectDashboard() {
  return (
    <Panel title="Projects" icon={<FolderOpen className="w-4 h-4" />}>
      <div className="p-4 text-center text-spatial-text-secondary">
        <FolderOpen className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-sm">Project dashboard coming soon</p>
        <p className="text-xs mt-1">Project management features coming soon</p>
      </div>
    </Panel>
  );
}