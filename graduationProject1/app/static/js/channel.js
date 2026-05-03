// ==========================================
// 商品与渠道分析专属脚本 (channel.js)
// 版本：基础稳定版 (移除复杂联动与辅助线，确保答辩 100% 稳定)
// ==========================================

const categoryChart = echarts.init(document.getElementById('categoryChart'));
const discountChart = echarts.init(document.getElementById('discountChart'));
const channelChart = echarts.init(document.getElementById('channelChart'));

// 监听窗口自适应大小变化
window.addEventListener('resize', () => { 
    categoryChart.resize(); 
    discountChart.resize(); 
    channelChart.resize(); 
});

async function updatePageData() {
    const filters = getFilters();
    
    // 开启基础加载动画
    const loadingCfg = { text: '数据加载中...', color: '#8ec5fc', maskColor: 'rgba(255, 255, 255, 0.7)' };
    categoryChart.showLoading('default', loadingCfg);
    discountChart.showLoading('default', loadingCfg);
    channelChart.showLoading('default', loadingCfg);

    try {
        // ================= [ F4.1 品类热度环形图 (空间紧凑优化版) ] =================
        const categoryData = await fetchData('/api/category_heat', filters);
        if (categoryData && categoryData.categories && categoryData.categories.length > 0) {
            const catMap = { 
                'Fashion': '服饰', 'Electronics': '电子产品', 'Furniture': '家居', 
                'Groceries': '生鲜', 'Sports': '运动用品', 'Kitchen': '厨具'
            };
            
            // 动态计算总数，用于填充环形图中心
            const totalCount = categoryData.counts.reduce((sum, val) => sum + val, 0);
            
            // 组合数据并按从大到小微调排序
            let pieData = categoryData.categories.map((c, i) => ({ 
                name: catMap[c] || c, 
                value: categoryData.counts[i] 
            })).sort((a, b) => b.value - a.value);
            
            // 自动将数值最大的扇区向外轻微抽离
            if (pieData.length > 0) {
                pieData[0].selected = true;
            }
            
            categoryChart.setOption({
                // 使用双标题，第二个标题定位在圆心
                title: [
                    { text: '核心商品品类热度', left: 'center', textStyle: { color: '#2c3e50', fontSize: 16, fontWeight: 'bold' }, top: '2%' },
                    { 
                        text: '覆盖总人次', 
                        subtext: totalCount.toLocaleString(),
                        left: '50%', 
                        top: '48%', // 💡 优化：微调高度，使其在视觉上更居中
                        textAlign: 'center', textVerticalAlign: 'middle',
                        textStyle: { fontSize: 13, color: '#5c6b7a', fontWeight: 'normal' },
                        // 💡 优化：稍微放大中心数字字号，填补中心留白
                        subtextStyle: { fontSize: 24, color: '#2c3e50', fontWeight: 'bold' } 
                    }
                ],
                tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' }, 
                legend: { show: false },
                color: ['#a1c4fd', '#fcb69f', '#96e6a1', '#e0c3fc', '#fbd2b9', '#8ec5fc'],
                series: [{ 
                    name: '品类热度',
                    type: 'pie', 
                    // 💡 核心优化：
                    // 内径由 55% 缩至 40%，外径由 75% 缩至 58%
                    // 内径缩小让环“抱”得更紧，外径缩小给周围的文字留出充足的展示空间
                    radius: ['40%', '58%'], 
                    center: ['50%', '50%'],
                    selectedMode: 'single', 
                    selectedOffset: 8,      
                    itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 }, 
                    // 💡 核心优化：缩短两段引线的长度，防止文字贴边被裁切
                    labelLine: { smooth: true, length: 10, length2: 15, lineStyle: { color: '#cbd5e0' } },
                    label: { 
                        show: true,
                        formatter: function(params) {
                            return `{name|${params.name}}\n{val|${params.value}} 人  {pct|${params.percent}%}`;
                        },
                        rich: {
                            name: { fontSize: 13, color: '#2c3e50', fontWeight: 'bold', padding: [0, 0, 4, 0] },
                            val: { fontSize: 12, color: '#5c6b7a' },
                            pct: { fontSize: 12, color: '#667eea', fontWeight: 'bold' }
                        }
                    },
                    data: pieData 
                }]
            });
        } else {
            categoryChart.clear();
        }

        // ================= [ F4.2 折扣敏感度双轴图 (精细化视觉升级版) ] =================
        const discountData = await fetchData('/api/discount_sensitivity', filters);
        if (discountData && discountData.discount_times && discountData.discount_times.length > 0) {
            discountChart.setOption({
                title: { text: '折扣使用频次与转化率关联', left: 'center', textStyle: { color: '#2c3e50', fontSize: 16, fontWeight: 'bold' }, top: '2%' },
                // 💡 优化 1：重写富文本 Tooltip，分别精准格式化人数与百分比
                tooltip: { 
                    trigger: 'axis', 
                    axisPointer: { type: 'shadow' },
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    borderColor: '#e0e6ed',
                    formatter: function (params) {
                        let html = `<div style="border-bottom:1px solid #eee; font-weight:bold; padding-bottom:5px; margin-bottom:5px;">折扣次数: ${params[0].name}</div>`;
                        params.forEach(p => {
                            if (p.seriesName === '覆盖用户数') {
                                html += `${p.marker} ${p.seriesName}: <span style="font-weight:bold; color:#2c3e50;">${p.value.toLocaleString()}</span> 人<br/>`;
                            } else if (p.seriesName === '购买转化率') {
                                // 强制保留 1 位小数
                                const rate = (p.value * 100).toFixed(1);
                                html += `${p.marker} ${p.seriesName}: <span style="font-weight:bold; color:${p.color};">${rate}%</span><br/>`;
                            }
                        });
                        return html;
                    }
                }, 
                legend: { data: ['覆盖用户数', '购买转化率'], bottom: '0%', textStyle: { color: '#5c6b7a' } },
                grid: { left: '8%', right: '8%', bottom: '12%', containLabel: true },
                // 💡 修复文字重叠：将 X 轴名称居中并向下偏移
                xAxis: { 
                    type: 'category', 
                    data: discountData.discount_times, 
                    name: '使用折扣次数',
                    nameLocation: 'middle',  // 将名称移到 X 轴正下方的中间
                    nameGap: 30,             // 拉开与 X 轴刻度数字的距离（30像素）
                    axisTick: { alignWithLabel: true } // 让刻度线与柱子对齐，视觉更清爽
                },
                yAxis: [ 
                    { type: 'value', name: '用户数', splitLine: { lineStyle: { type: 'dashed', color: '#f0f4f8' } } }, 
                    // 💡 优化 2：Y轴坐标轴标签也保留 1 位小数，保持全局数据颗粒度一致
                    { type: 'value', name: '转化率', axisLabel: { formatter: v => (v*100).toFixed(1)+'%' }, splitLine: { show: false } } 
                ],
                series: [
                    { 
                        name: '覆盖用户数', type: 'bar', data: discountData.counts, barWidth: '40%', 
                        itemStyle: { color: '#fcb69f', borderRadius: [6, 6, 0, 0] } 
                    },
                    { 
                        name: '购买转化率', type: 'line', yAxisIndex: 1, data: discountData.rates, smooth: true, 
                        symbol: 'emptyCircle', symbolSize: 8,
                        itemStyle: { color: '#8ec5fc' }, 
                        lineStyle: { width: 3, shadowColor: 'rgba(142, 197, 252, 0.4)', shadowBlur: 8, shadowOffsetY: 3 },
                        // 💡 优化 3：折线图节点直显，直接在曲线上显示转化率百分比
                        label: {
                            show: true,
                            position: 'top',
                            formatter: p => (p.value * 100).toFixed(1) + '%',
                            color: '#667eea',
                            fontSize: 12,
                            fontWeight: 'bold',
                            backgroundColor: 'rgba(255,255,255,0.7)',
                            padding: [2, 4],
                            borderRadius: 4
                        }
                    }
                ]
            });
        } else {
            discountChart.clear();
        }

        // ================= [ F4.3 渠道转化气泡图 (参数精调版) ] =================
        const channelData = await fetchData('/api/channel_conversion', filters);
        if (channelData && channelData.bubble_data && channelData.bubble_data.length > 0) {
            const chMap = { 'Organic':'自然搜索', 'Paid Ads':'付费广告', 'Referral':'用户推荐', 'Social Media':'社交媒体', 'Social':'社交媒体', 'Email':'邮件营销' };
            const bubbleColors = ['#8ec5fc', '#96e6a1', '#fcb69f', '#e0c3fc', '#fbd2b9', '#a1c4fd'];
            
            channelChart.setOption({
                title: { text: '引流渠道综合效能评估', left: 'center', textStyle: { color: '#2c3e50', fontSize: 16, fontWeight: 'bold' }, top: '2%' },
                grid: { left: '8%', right: '8%', bottom: '12%', containLabel: true },
                tooltip: { 
                    backgroundColor: 'rgba(255, 255, 255, 0.95)', 
                    borderColor: '#e0e6ed',
                    padding: 12,
                    formatter: p => `<div style="border-bottom: 2px solid ${p.color}; font-weight:bold; padding-bottom:6px; margin-bottom:8px; font-size: 14px;">${p.data.name}</div>
                               <span style="color:#5c6b7a">平均年收入:</span> <span style="font-weight:bold">$${p.data.value[0].toLocaleString()}</span><br/>
                               <span style="color:#5c6b7a">购买转化率:</span> <span style="font-weight:bold">${(p.data.value[1]*100).toFixed(1)}%</span><br/>
                               <span style="color:#5c6b7a">引入用户数:</span> <span style="font-weight:bold">${p.data.value[2].toLocaleString()}</span> 人`
                },
                xAxis: { 
                    type: 'value', 
                    name: '平均年收入 (USD)', 
                    nameLocation: 'middle',
                    nameGap: 35,
                    // 💡 调整 1：将 X 轴起点固定为您要求的 84600
                    min: 84600, 
                    scale: true, 
                    axisLabel: { formatter: value => '$' + value.toLocaleString() },
                    splitLine: { show: false }
                }, 
                yAxis: { 
                    type: 'value', 
                    name: '购买转化率', 
                    scale: true, 
                    axisLabel: { formatter: v => (v*100).toFixed(1)+'%' }, 
                    splitLine: { lineStyle: { type: 'dashed', color: '#f0f4f8' } },
                    splitArea: { show: true, areaStyle: { color: ['rgba(250,250,250,0.3)', 'rgba(200,200,200,0.05)'] } }
                },
                series: [{ 
                    type: 'scatter', 
                    data: channelData.bubble_data.map((item, i) => ({ 
                        name: chMap[item[3]] || item[3], 
                        value: item, 
                        itemStyle: { 
                            color: bubbleColors[i % bubbleColors.length], 
                            opacity: 0.9, 
                            borderColor: '#ffffff',
                            borderWidth: 1.5,
                            shadowBlur: 10, 
                            shadowColor: 'rgba(0,0,0,0.1)' 
                        } 
                    })), 
                    // 💡 调整 2：将气泡缩放系数调为 0.8，保底大小降至 15
                    symbolSize: d => Math.max(15, Math.sqrt(d[2]) * 0.6), 
                    label: { 
                        show: true, 
                        // 💡 调整 3：保持文本居中
                        position: 'inside', 
                        formatter: p => p.data.name, 
                        color: '#fff', 
                        fontWeight: 'bold',
                        fontSize: 11
                    }
                }]
            });
        } else {
            channelChart.clear();
        }
    } catch (error) {
        console.error("加载商品与渠道数据失败:", error);
    } finally {
        // 关闭加载动画
        categoryChart.hideLoading();
        discountChart.hideLoading();
        channelChart.hideLoading();
    }
}

// 绑定防抖更新函数并初始加载
window.debouncedUpdate = debounce(updatePageData, 300);
document.addEventListener('DOMContentLoaded', updatePageData);