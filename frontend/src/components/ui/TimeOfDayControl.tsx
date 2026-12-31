import { useMemo } from 'react';
import { clsx } from 'clsx';
import { 
  Sun, Moon, Play, Pause, FastForward, 
  RotateCcw, Clock, Sunrise, Sunset 
} from 'lucide-react';
import { Button } from './Button';
import { Panel } from './Panel';
import { useWorldStore } from '../../stores/worldStore';

export function TimeOfDayControl() {
  const { 
    timeOfDay, setTimeOfDay, 
    cycleSpeed, setCycleSpeed, 
    cyclePlaying, setCyclePlaying 
  } = useWorldStore();

  const timeLabels = useMemo(() => {
    const hour = timeOfDay * 24;
    const h = Math.floor(hour);
    const m = Math.floor((hour - h) * 60);
    const period = h >= 12 ? 'PM' : 'AM';
    const displayHour = h % 12 || 12;
    return `${displayHour}:${m.toString().padStart(2, '0')} ${period}`;
  }, [timeOfDay]);

  const getTimeOfDayName = (t: number) => {
    if (t < 0.05) return 'Deep Night';
    if (t < 0.15) return 'Dawn';
    if (t < 0.25) return 'Sunrise';
    if (t < 0.4) return 'Morning';
    if (t < 0.55) return 'Noon';
    if (t < 0.7) return 'Afternoon';
    if (t < 0.85) return 'Sunset';
    if (t < 0.95) return 'Dusk';
    return 'Night';
  };

  const phase = getTimeOfDayName(timeOfDay);

  const presets = [
    { label: 'Sunrise', time: 0.2, icon: <Sunrise className="w-4 h-4" /> },
    { label: 'Noon', time: 0.5, icon: <Sun className="w-4 h-4" /> },
    { label: 'Sunset', time: 0.75, icon: <Sunset className="w-4 h-4" /> },
    { label: 'Midnight', time: 0.0, icon: <Moon className="w-4 h-4" /> },
  ];

  return (
    <Panel title="Time of Day" icon={<Clock className="w-4 h-4" />}>
      <div className="space-y-4">
        {/* Current time display */}
        <div className="text-center py-4">
          <div className="text-3xl font-mono font-bold text-spatial-text mb-1">
            {timeLabels}
          </div>
          <div className="text-sm text-spatial-accent">
            {phase}
          </div>
          <div className="text-xs text-spatial-text-muted mt-1">
            Cycle: {cyclePlaying ? 'Playing' : 'Paused'} • Speed: {(cycleSpeed * 100000).toFixed(1)}x
          </div>
        </div>

        {/* Time slider */}
        <div className="space-y-2">
          <label className="flex justify-between text-xs text-spatial-text-secondary">
            <span>Time of Day</span>
            <span className="font-mono text-spatial-text">{Math.round(timeOfDay * 24)}h</span>
          </label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.001"
            value={timeOfDay}
            onChange={(e) => setTimeOfDay(Number(e.target.value))}
            className="w-full"
          />
        </div>

        {/* Preset buttons */}
        <div className="grid grid-cols-4 gap-2">
          {presets.map((preset) => (
            <Button
              key={preset.label}
              variant={Math.abs(timeOfDay - preset.time) < 0.02 ? 'primary' : 'secondary'}
              size="sm"
              className="h-auto py-2"
              onClick={() => setTimeOfDay(preset.time)}
            >
              {preset.icon}
              <span className="block text-xs">{preset.label}</span>
            </Button>
          ))}
        </div>

        {/* Cycle speed */}
        <div className="space-y-2">
          <label className="flex justify-between text-xs text-spatial-text-secondary">
            <span>Cycle Speed</span>
            <span className="font-mono text-spatial-text">
              {(cycleSpeed * 100000).toFixed(1)}x
            </span>
          </label>
          <input
            type="range"
            min="0"
            max="1000"
            step="10"
            value={cycleSpeed * 100000}
            onChange={(e) => setCycleSpeed(Number(e.target.value) / 100000)}
            className="w-full"
          />
          <div className="flex gap-1">
            {[1, 10, 100, 1000].map((mult) => (
              <Button
                key={mult}
                variant={cycleSpeed * 100000 === mult ? 'primary' : 'ghost'}
                size="sm"
                className="flex-1 py-1 text-xs"
                onClick={() => setCycleSpeed(mult / 100000)}
              >
                {mult}x
              </Button>
            ))}
          </div>
        </div>

        {/* Playback controls */}
        <div className="flex items-center gap-2">
          <Button
            variant={cyclePlaying ? 'primary' : 'secondary'}
            size="sm"
            className="flex-1"
            onClick={() => setCyclePlaying(!cyclePlaying)}
          >
            {cyclePlaying ? (
              <>
                <Pause className="w-4 h-4 mr-1" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4 mr-1" />
                Play
              </>
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setTimeOfDay(0); setCyclePlaying(false); }}
            aria-label="Reset to midnight"
          >
            <RotateCcw className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setCycleSpeed(0.001); setCyclePlaying(true); }}
            aria-label="Fast forward"
          >
            <FastForward className="w-4 h-4" />
          </Button>
        </div>

        {/* Quick actions */}
        <div className="pt-2 border-t border-spatial-border space-y-2">
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setTimeOfDay(0.2)}>
            <Sunrise className="w-4 h-4 mr-2" /> Jump to Sunrise (6:00 AM)
          </Button>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setTimeOfDay(0.5)}>
            <Sun className="w-4 h-4 mr-2" /> Jump to Noon (12:00 PM)
          </Button>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setTimeOfDay(0.75)}>
            <Sunset className="w-4 h-4 mr-2" /> Jump to Sunset (6:00 PM)
          </Button>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setTimeOfDay(0.0)}>
            <Moon className="w-4 h-4 mr-2" /> Jump to Midnight (12:00 AM)
          </Button>
        </div>
      </div>
    </Panel>
  );
}