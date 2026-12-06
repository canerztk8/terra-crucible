import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CloudRain,
  Cpu,
  Flame,
  Layers,
  Play,
  RotateCcw,
  Square,
  Zap,
} from 'lucide-react';
import { SimulationEngine } from '../../engine/sim/SimulationEngine';
import { WORLD_WIDTH } from '../../engine/sim/WorldGrid';

interface InstrumentsPanelProps {
  sim: SimulationEngine;
  sectorCoord: [number, number];
  onSelectElement: (id: number) => void;
  onClose: () => void;
}

export const InstrumentsPanel: React.FC<InstrumentsPanelProps> = ({
  sim,
  sectorCoord,
  onSelectElement,
  onClose,
}) => {
  const [, setTickRefresh] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setTickRefresh((t) => (t + 1) & 65535), 220);
    return () => window.clearInterval(id);
  }, []);

  const samples = sim.systems.oscilloscopeSamples;
  const maxTemp = Math.max(100, ...samples.map((s) => s.temp));
  const vPoints =
    samples.length >= 2
      ? samples
          .map((s, idx) => {
            const x = (idx / Math.max(1, samples.length - 1)) * 276;
            const y = 70 - Math.max(0, Math.min(1, s.voltage / 5.0)) * 62;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '0,68 276,68';

  const tPoints =
    samples.length >= 2
      ? samples
          .map((s, idx) => {
            const x = (idx / Math.max(1, samples.length - 1)) * 276;
            const y = 70 - Math.max(0, Math.min(1, (s.temp + 40) / (maxTemp + 40))) * 62;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '0,62 276,62';

  const latestSample = samples[samples.length - 1];

  const handleSeedRainCloud = () => {
    const cloudId = sim.registry.getId('cloud_vapor');
    sim.history.pushSnapshot(sim.grid, sim.ambientTemp);
    for (let y = 26; y <= 44; y++) {
      for (let x = 220; x <= 680; x += 2) {
        if (Math.sin(x * 0.05) + Math.cos(y * 0.3) > -0.2) {
          sim.grid.setCell(x, y, cloudId, 10);
        }
      }
    }
    setStatusMsg('Seeded rainstorm cloud band across sky.');
  };

  const handleSpawnRover = () => {
    sim.rigidBodies.spawnMotorVehicle(sim.grid, Math.round(WORLD_WIDTH * 0.45), 140, 0.08);
    setStatusMsg('Spawned articulated motorized rover (forward drive).');
  };

  const handleSetRoverTorque = (torque: number, enabled: boolean) => {
    for (const j of sim.rigidBodies.wheelJoints) {
      j.motorTorque = torque;
      j.enabled = enabled;
    }
    setStatusMsg(enabled ? `Rover motor torque set to ${torque > 0 ? 'Forward' : 'Reverse'}.` : 'Rover drive disengaged.');
  };

  return (
    <aside className="tc-studio-drawer" id="panel-instruments">
      <div className="tc-studio-header">
        <h2>Lab Instruments &amp; Geophysics</h2>
        <button className="tc-btn" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="tc-studio-body">
        {/* Runtime Engine Status (#42, #41) */}
        <div className="tc-section">
          <div className="tc-row-between">
            <span className="tc-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Cpu size={12} color="#d99b38" /> Physics Kernel
            </span>
            <span className="tc-badge locked" id="wasm-backend-badge">
              {sim.backendName}
            </span>
          </div>
          <div className="tc-row-between">
            <span className="tc-mono-label">Elements</span>
            <span className="tc-mono-label">{sim.registry.elements.length}</span>
          </div>
          <div className="tc-row-between">
            <span className="tc-mono-label">Active Sector</span>
            <span className="tc-mono-label">
              ({sectorCoord[0]}, {sectorCoord[1]})
            </span>
          </div>
        </div>

        {/* Live Dual-Channel Oscilloscope (#35) */}
        <div className="tc-section">
          <div className="tc-row-between">
            <span className="tc-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Activity size={12} color="#4fa8b8" /> Oscilloscope Probe
            </span>
            <button
              className="tc-btn"
              style={{ padding: '2px 6px', fontSize: 10 }}
              onClick={() => onSelectElement(sim.registry.getId('oscilloscope_probe'))}
            >
              Equip Probe
            </button>
          </div>
          <svg className="tc-osc-svg" viewBox="0 0 280 76">
            <line x1="0" y1="38" x2="280" y2="38" stroke="#222933" strokeDasharray="3 3" />
            <line x1="140" y1="0" x2="140" y2="76" stroke="#222933" strokeDasharray="3 3" />
            <polyline fill="none" stroke="#4fa8b8" strokeWidth="1.6" points={vPoints} />
            <polyline fill="none" stroke="#d99b38" strokeWidth="1.4" points={tPoints} />
          </svg>
          <div className="tc-row-between">
            <span className="tc-mono-label" style={{ color: '#6fd3e5' }}>
              V: {latestSample ? `${latestSample.voltage.toFixed(2)} V` : '--'}
            </span>
            <span className="tc-mono-label" style={{ color: '#d99b38' }}>
              T: {latestSample ? `${latestSample.temp.toFixed(1)} °C` : '--'}
            </span>
          </div>
        </div>

        {/* Peak Blast Gauge & Nuclear Monitor (#19, #31) */}
        <div className="tc-section">
          <div className="tc-row-between">
            <span className="tc-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Zap size={12} color="#d99b38" /> Blast &amp; Nuclear Telemetry
            </span>
            <button
              className="tc-btn"
              style={{ padding: '2px 6px', fontSize: 10 }}
              onClick={() => {
                sim.systems.blastPeakPressure = 0;
                sim.systems.blastPeakShock = 0;
              }}
            >
              <RotateCcw size={10} /> Reset
            </button>
          </div>
          <div className="tc-row-between">
            <span className="tc-mono-label">Peak Gauge Pressure</span>
            <span className="tc-mono-label" id="blast-peak-val">
              {sim.systems.blastPeakPressure.toFixed(1)} kPa · Shock {sim.systems.blastPeakShock.toFixed(1)}
            </span>
          </div>
          <div className="tc-row-between">
            <span className="tc-mono-label">²³⁵U Fission Events</span>
            <span className="tc-mono-label" id="fission-count-val">
              {sim.systems.fissionEvents}
            </span>
          </div>
        </div>

        {/* Geophysics, Weather & Motorized Rover (#21, #23, #34) */}
        <div className="tc-section">
          <div className="tc-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Layers size={12} color="#d99b38" /> Hazards &amp; Vehicles
          </div>
          <div className="tc-row-between">
            <span className="tc-mono-label">Fault Strain / Active Clouds</span>
            <span className="tc-mono-label">
              {sim.systems.faultStress.toFixed(0)}% · {sim.systems.cloudCount}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              id="btn-trigger-quake"
              className="tc-btn danger"
              style={{ justifyContent: 'center' }}
              onClick={() => {
                sim.systems.triggerEarthquake(6.5);
                setStatusMsg('Seismic fault ruptured: Magnitude 6.5 earthquake active.');
              }}
            >
              <AlertTriangle size={12} /> Quake M6.5
            </button>
            <button
              id="btn-seed-cloud"
              className="tc-btn"
              style={{ justifyContent: 'center' }}
              onClick={handleSeedRainCloud}
            >
              <CloudRain size={12} /> Rain Cloud
            </button>
          </div>
          <div className="tc-controls-row" style={{ gap: 4 }}>
            <button
              id="btn-spawn-rover"
              className="tc-btn primary"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={handleSpawnRover}
            >
              <Play size={12} /> Spawn Rover
            </button>
            <button
              className="tc-btn"
              onClick={() => handleSetRoverTorque(-0.08, true)}
              title="Reverse Motor Drive"
            >
              Rev
            </button>
            <button
              className="tc-btn"
              onClick={() => handleSetRoverTorque(0, false)}
              title="Stop Motor"
            >
              <Square size={10} />
            </button>
          </div>
          {statusMsg && (
            <div className="tc-mono-label" style={{ color: 'var(--accent-brass)' }}>
              {statusMsg}
            </div>
          )}
        </div>

        {/* Reaction Discovery Log (#20) */}
        <div className="tc-section">
          <div className="tc-row-between">
            <span className="tc-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Flame size={12} color="#d99b38" /> Discovered Reactions ({sim.systems.discoveries.length})
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto' }}>
            {sim.systems.discoveries.length === 0 ? (
              <div className="tc-mono-label">Mix reactive substances to log stoichiometry here.</div>
            ) : (
              sim.systems.discoveries.map((d, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 10.5,
                    fontFamily: 'var(--font-mono)',
                    padding: '4px 6px',
                    background: 'var(--bg-basalt)',
                    borderRadius: 3,
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {d.label} <span style={{ color: 'var(--text-muted)' }}>@{d.tick}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
