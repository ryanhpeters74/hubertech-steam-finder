/** Only the parts of ECharts in use. Import this file dynamically, so the page can show before it loads. */
import { LineChart, ScatterChart } from 'echarts/charts';
import { BrushComponent, GridComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

use([ScatterChart, LineChart, BrushComponent, GridComponent, CanvasRenderer]);

export { init };
export type { ECharts } from 'echarts/core';
