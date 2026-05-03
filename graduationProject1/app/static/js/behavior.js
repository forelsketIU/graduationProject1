let timeChart, discountChart, sankeyChart, loyaltyChart;

document.addEventListener('DOMContentLoaded', () => {
    timeChart = echarts.init(document.getElementById('timeChart'));
    discountChart = echarts.init(document.getElementById('discountChart'));
    sankeyChart = echarts.init(document.getElementById('sankeyChart'));
    loyaltyChart = echarts.init(document.getElementById('loyaltyChart'));

    window.addEventListener('resize', () => { 
        [timeChart, discountChart, sankeyChart, loyaltyChart].forEach(c => c && c.resize());
    });

    updatePageData();
});

async function updatePageData() {
    const filters = getFilters();
    const loadingCfg = { text: '数据加载中...', color: '#8ec5fc', maskColor: 'rgba(255, 255, 255, 0.7)' };
    [timeChart, discountChart, sankeyChart, loyaltyChart].forEach(c => c.showLoading('default', loadingCfg));

    try {
        // 1. 停留时长双轴图
        const timeRes = await fetchData('/api/time_vs_purchase', filters);
        timeChart.setOption({
            title: { text: '停留时长与转化效能', left: 'center', textStyle: {fontSize: 14} },
            tooltip: { trigger: 'axis' },
            legend: { data: ['人数', '转化率'], bottom: 0 },
            xAxis: { type: 'category', data: timeRes.time_bins },
            yAxis: [{ type: 'value' }, { type: 'value', axisLabel: {formatter: '{value}%'} }],
            series: [
                { name: '人数', type: 'bar', data: timeRes.counts, itemStyle: {color: '#a1c4fd'} },
                { name: '转化率', type: 'line', yAxisIndex: 1, data: timeRes.rates.map(v => (v*100).toFixed(1)), smooth: true, itemStyle: {color: '#fcb69f'} }
            ]
        });

        // 2. 领券双轴图
        const discRes = await fetchData('/api/discount_sensitivity', filters);
        discountChart.setOption({
            title: { text: '领券频次与转化效能', left: 'center', textStyle: {fontSize: 14} },
            tooltip: { trigger: 'axis' },
            legend: { data: ['用户数', '转化率'], bottom: 0 },
            xAxis: { type: 'category', data: discRes.discount_times.map(v => v+'张') },
            yAxis: [{ type: 'value' }, { type: 'value', axisLabel: {formatter: '{value}%'} }],
            series: [
                { name: '用户数', type: 'bar', data: discRes.counts, itemStyle: {color: '#84fab0'} },
                { name: '转化率', type: 'line', yAxisIndex: 1, data: discRes.rates.map(v => (v*100).toFixed(1)), smooth: true, itemStyle: {color: '#ff9a9e'} }
            ]
        });

        // 3. 桑基图 (💡 修复铺满与文字遮挡)
        const sankeyRes = await fetchData('/api/sankey_data', filters);
        sankeyChart.setOption({
            title: { text: '全链路引流归因流向图', left: 'center', top: '2%' },
            tooltip: { trigger: 'item' },
            series: [{
                type: 'sankey',
                left: '2%', right: '8%', top: '12%', bottom: '8%', // 💡 留出右侧空间给文字
                nodeWidth: 25, nodeGap: 15, nodeAlign: 'justify',
                data: sankeyRes.nodes, links: sankeyRes.links,
                lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.4 },
                label: { fontWeight: 'bold' },
                emphasis: { focus: 'adjacency' }
            }]
        });

        // 4. 行为特征对比条形图 (💡 压轴新方案)
        const sigRes = await fetchData('/api/significance_data', filters);
        loyaltyChart.setOption({
            title: { text: '核心归因：已购与未购人群的行为特征对比', left: 'center', top: '2%' },
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
            legend: { data: ['已购转化群', '高潜流失群'], bottom: '5%' },
            grid: { left: '15%', right: '10%', bottom: '15%', top: '15%' },
            xAxis: { type: 'value', name: '指标均值', splitLine: { lineStyle: { type: 'dashed' } } },
            yAxis: { type: 'category', data: sigRes.categories, axisLabel: { fontWeight: 'bold' } },
            series: [
                {
                    name: '已购转化群',
                    type: 'bar',
                    data: sigRes.buyers,
                    itemStyle: { color: '#8ec5fc', borderRadius: [0, 5, 5, 0] },
                    label: { show: true, position: 'right' }
                },
                {
                    name: '高潜流失群',
                    type: 'bar',
                    data: sigRes.non_buyers,
                    itemStyle: { color: '#e2f0fb', borderRadius: [0, 5, 5, 0] },
                    label: { show: true, position: 'right' }
                }
            ]
        });

    } finally {
        [timeChart, discountChart, sankeyChart, loyaltyChart].forEach(c => {
            if(c) { c.hideLoading(); c.resize(); }
        });
    }
}

window.debouncedUpdate = debounce(updatePageData, 300);