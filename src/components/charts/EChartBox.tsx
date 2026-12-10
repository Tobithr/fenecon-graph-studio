import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import * as echarts from 'echarts';
import type { ECharts, EChartsOption } from 'echarts';

export interface EChartBoxHandle {
  exportImage: (type: 'png' | 'svg', fileName: string) => void;
  resetZoom: () => void;
  getInstance: () => ECharts | null;
}

interface EChartBoxProps {
  option: EChartsOption;
  className?: string;
  height?: number | string;
  renderer?: 'canvas' | 'svg';
  theme?: 'light' | 'dark';
  onDataZoom?: (startPct: number, endPct: number) => void;
}

export const EChartBox = forwardRef<EChartBoxHandle, EChartBoxProps>(
  function EChartBox(
    {
      option,
      className = '',
      height = 420,
      renderer = 'canvas',
      theme = 'light',
      onDataZoom,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const chartRef = useRef<ECharts | null>(null);
    const onDataZoomRef = useRef(onDataZoom);
    onDataZoomRef.current = onDataZoom;

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const chart = echarts.init(el, undefined, { renderer });
      chartRef.current = chart;

      const handleZoom = (params: unknown) => {
        if (!onDataZoomRef.current) return;
        const p = params as {
          start?: number;
          end?: number;
          batch?: { start?: number; end?: number }[];
        };
        const start = p.batch?.[0]?.start ?? p.start;
        const end = p.batch?.[0]?.end ?? p.end;
        if (typeof start === 'number' && typeof end === 'number') {
          onDataZoomRef.current(start, end);
        }
      };

      chart.on('datazoom', handleZoom);

      const resizeObserver = new ResizeObserver(() => {
        chart.resize();
      });
      resizeObserver.observe(el);

      return () => {
        resizeObserver.disconnect();
        chart.off('datazoom', handleZoom);
        chart.dispose();
        chartRef.current = null;
      };
    }, [renderer]);

    useEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;
      chart.setOption(option, { notMerge: true, lazyUpdate: false });
    }, [option, theme]);

    useImperativeHandle(ref, () => ({
      exportImage: (type: 'png' | 'svg', fileName: string) => {
        const chart = chartRef.current;
        if (!chart) return;
        const bg = theme === 'dark' ? '#090d16' : '#ffffff';

        if (type === 'svg' && renderer === 'canvas') {
          // Render a crisp temporary SVG instance for vector export
          const el = containerRef.current;
          if (!el) return;
          const tempDiv = document.createElement('div');
          tempDiv.style.width = `${el.clientWidth || 1200}px`;
          tempDiv.style.height = `${el.clientHeight || 520}px`;
          tempDiv.style.position = 'fixed';
          tempDiv.style.left = '-99999px';
          document.body.appendChild(tempDiv);
          const svgChart = echarts.init(tempDiv, undefined, { renderer: 'svg' });
          svgChart.setOption(
            { ...option, animation: false, backgroundColor: bg },
            { notMerge: true }
          );
          const dataUrl = svgChart.getDataURL({
            type: 'svg',
            backgroundColor: bg,
          });
          svgChart.dispose();
          document.body.removeChild(tempDiv);
          triggerDownload(dataUrl, `${fileName}.svg`);
          return;
        }

        const dataUrl = chart.getDataURL({
          type,
          pixelRatio: 2,
          backgroundColor: bg,
        });
        triggerDownload(dataUrl, `${fileName}.${type}`);
      },
      resetZoom: () => {
        const chart = chartRef.current;
        if (!chart) return;
        chart.dispatchAction({
          type: 'dataZoom',
          start: 0,
          end: 100,
        });
      },
      getInstance: () => chartRef.current,
    }));

    return (
      <div
        ref={containerRef}
        className={className}
        style={{ width: '100%', height: typeof height === 'number' ? `${height}px` : height }}
      />
    );
  }
);

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
