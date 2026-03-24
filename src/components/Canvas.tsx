import React, { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Line } from 'react-konva';
import { DrawingLine } from '../types';

interface CanvasProps {
  lines: DrawingLine[];
  onDraw?: (lines: DrawingLine[]) => void;
  isReadOnly?: boolean;
  color?: string;
  strokeWidth?: number;
  brushSkin?: string;
  isClimbMode?: boolean;
}

export const Canvas: React.FC<CanvasProps> = ({
  lines,
  onDraw,
  isReadOnly = false,
  color = '#000000',
  strokeWidth = 5,
  brushSkin,
  isClimbMode = false
}) => {
  const isDrawing = useRef(false);
  const stageRef = useRef<any>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight
        });
      }
    };

    updateSize();
    
    const observer = new ResizeObserver(updateSize);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    
    window.addEventListener('resize', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  const handleMouseDown = (e: any) => {
    if (isReadOnly) return;
    
    // Prevent default behavior for touch events to avoid scrolling
    if (e.evt && e.evt.type.startsWith('touch')) {
      e.evt.preventDefault();
    }

    isDrawing.current = true;
    const stage = e.target.getStage();
    const pos = stage.getPointerPosition();
    
    if (!pos) return;
    
    // Normalize coordinates
    const normalizedX = (pos.x / containerSize.width) * 1000;
    const normalizedY = (pos.y / containerSize.height) * 1000;
    
    // Rainbow effect: Change color for each new line
    let finalColor = color;
    if (brushSkin === 'rainbow') {
      const colors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
      finalColor = colors[Math.floor(Math.random() * colors.length)];
    }
    
    onDraw?.([...lines, { tool: 'pen', points: [normalizedX, normalizedY], color: finalColor, strokeWidth, brushSkin }]);
  };

  const handleMouseMove = (e: any) => {
    if (!isDrawing.current || isReadOnly) return;

    // Prevent default behavior for touch events to avoid scrolling
    if (e.evt && e.evt.type.startsWith('touch')) {
      e.evt.preventDefault();
    }

    const stage = e.target.getStage();
    const point = stage.getPointerPosition();
    
    if (!point) return;
    
    // Normalize coordinates
    const normalizedX = (point.x / containerSize.width) * 1000;
    const normalizedY = (point.y / containerSize.height) * 1000;
    
    const lastLine = lines[lines.length - 1];
    
    if (!lastLine) return;

    // Optimization: Only add point if it's far enough from the last point
    const lastX = lastLine.points[lastLine.points.length - 2];
    const lastY = lastLine.points[lastLine.points.length - 1];
    const dist = Math.sqrt(Math.pow(normalizedX - lastX, 2) + Math.pow(normalizedY - lastY, 2));
    
    if (dist < 3) return; // Skip if movement is too small for better performance and smoother lines

    // Add point to the last line
    const newLastLine = {
      ...lastLine,
      points: lastLine.points.concat([normalizedX, normalizedY])
    };

    const newLines = [...lines.slice(0, -1), newLastLine];
    onDraw?.(newLines);
  };

  const handleMouseUp = () => {
    isDrawing.current = false;
  };

  return (
    <div ref={containerRef} className="w-full h-full bg-white rounded-lg shadow-inner overflow-hidden cursor-crosshair relative">
      {isClimbMode && (
        <div className="absolute inset-x-0 bottom-0 opacity-[0.03] pointer-events-none flex items-end justify-center">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-64">
            <path d="M0 100 L30 40 L50 70 L80 20 L100 100 Z" fill="currentColor" className="text-slate-900" />
          </svg>
        </div>
      )}
      <Stage
        width={containerSize.width}
        height={containerSize.height}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchStart={handleMouseDown}
        onTouchMove={handleMouseMove}
        onTouchEnd={handleMouseUp}
        ref={stageRef}
      >
        <Layer>
          {lines.map((line, i) => (
            <Line
              key={i}
              points={line.points.map((p, idx) => {
                // De-normalize coordinates for rendering
                const scale = idx % 2 === 0 ? containerSize.width / 1000 : containerSize.height / 1000;
                return p * scale;
              })}
              stroke={line.color}
              strokeWidth={line.strokeWidth}
              tension={0.5}
              lineCap="round"
              lineJoin="round"
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              hitStrokeWidth={0}
              listening={false}
              shadowBlur={line.brushSkin === 'neon' ? 15 : line.brushSkin === 'glow' ? 10 : 0}
              shadowColor={line.brushSkin === 'neon' ? line.color : line.brushSkin === 'glow' ? '#ffffff' : undefined}
              shadowOpacity={line.brushSkin ? 0.8 : 0}
              dash={line.brushSkin === 'chalk' ? [1, 5] : undefined}
              globalCompositeOperation={
                line.tool === 'eraser' ? 'destination-out' : 'source-over'
              }
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
};
