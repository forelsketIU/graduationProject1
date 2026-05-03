import pandas as pd
import numpy as np

class AnalyticsService:
    """
    业务逻辑层 (Service Layer)
    负责所有的统计计算、数据聚合和业务规则处理
    """

    @staticmethod
    def calculate_kpis(df_filtered, global_kpi_stats):
        """F1.1 计算核心 KPI 及其与基准的差值 (6指标升级版)"""
        if df_filtered.empty:
            return {
                'filtered': {'total_users': 0, 'purchase_rate': 0, 'avg_satisfaction': 0, 'avg_time': 0, 'repurchase_rate': 0, 'avg_session': 0},
                'diff': {'purchase_rate': 0, 'avg_satisfaction': 0, 'avg_time': 0, 'repurchase_rate': 0, 'avg_session': 0}
            }
        
        buyers = df_filtered[df_filtered['PurchaseStatus'] == 1]
        rep_rate = float(len(buyers[buyers['NumberOfPurchases'] > 1]) / len(buyers)) if len(buyers) > 0 else 0.0

        filtered_stats = {
            'total_users': int(len(df_filtered)),
            'purchase_rate': float(df_filtered['PurchaseStatus'].mean()),
            'avg_satisfaction': float(df_filtered['CustomerSatisfaction'].mean()),
            'avg_time': float(df_filtered['TimeSpentOnWebsite'].mean()),
            'repurchase_rate': rep_rate,               # [新增] 筛选人群复购率
            'avg_session': float(df_filtered['SessionCount'].mean()) # [新增] 筛选人群客均会话
        }
        
        # 计算差值 (Delta)
        diff = {
            'purchase_rate': filtered_stats['purchase_rate'] - global_kpi_stats.get('purchase_rate', 0),
            'avg_satisfaction': filtered_stats['avg_satisfaction'] - global_kpi_stats.get('avg_satisfaction', 0),
            'avg_time': filtered_stats['avg_time'] - global_kpi_stats.get('avg_time', 0),
            'repurchase_rate': filtered_stats['repurchase_rate'] - global_kpi_stats.get('repurchase_rate', 0),
            'avg_session': filtered_stats['avg_session'] - global_kpi_stats.get('avg_session', 0)
        }
        
        return {'filtered': filtered_stats, 'diff': diff}

    @staticmethod
    def get_sankey_data(df):
        """F2.1 全链路桑基图数据逻辑 (引流渠道 -> 终端设备 -> 转化状态)"""
        if df.empty: 
            return {'nodes': [], 'links': []}

        # 业务字典映射
        src_map = {'Organic': '搜索流量', 'Paid Ads': '付费广告', 'Referral': '外链引流', 'Social Media': '社媒营销', 'Email': '邮件营销'}
        dev_map = {'Mobile': '移动端', 'Desktop': '桌面端', 'Tablet': '平板端'}

        links = []
        nodes_set = set()

        # 第一层链路：引流渠道 -> 终端设备
        # 使用 size() 聚合计算组合数量
        grouped_1 = df.groupby(['ReferralSource', 'PreferredDevice'], observed=False).size().reset_index(name='count')
        for _, row in grouped_1.iterrows():
            if row['count'] > 0:
                src_name = src_map.get(row['ReferralSource'], row['ReferralSource'])
                dev_name = dev_map.get(row['PreferredDevice'], row['PreferredDevice'])
                links.append({'source': src_name, 'target': dev_name, 'value': int(row['count'])})
                nodes_set.add(src_name)
                nodes_set.add(dev_name)

        # 第二层链路：终端设备 -> 最终转化状态
        grouped_2 = df.groupby(['PreferredDevice', 'PurchaseStatus'], observed=False).size().reset_index(name='count')
        for _, row in grouped_2.iterrows():
            if row['count'] > 0:
                dev_name = dev_map.get(row['PreferredDevice'], row['PreferredDevice'])
                # 兼容处理布尔值/整型/字符串
                status_name = '🛍️ 已购转化' if str(row['PurchaseStatus']) in ['1', '1.0'] else '💨 流失/浏览'
                links.append({'source': dev_name, 'target': status_name, 'value': int(row['count'])})
                nodes_set.add(dev_name)
                nodes_set.add(status_name)

        # ECharts 要求的 nodes 格式: [{'name': '节点名'}]
        nodes = [{'name': n} for n in nodes_set]
        
        return {'nodes': nodes, 'links': links}
    
    @staticmethod
    def get_device_data(df):
        """F2.2 设备偏好逻辑"""
        if df.empty: return {'devices': [], 'users': [], 'rates': []}
        
        grouped = df.groupby('PreferredDevice').agg(
            total_users=('PurchaseStatus', 'count'),
            buyers=('PurchaseStatus', 'sum')
        ).reset_index()
        grouped['purchase_rate'] = grouped['buyers'] / grouped['total_users']
        
        return {
            'devices': grouped['PreferredDevice'].tolist(),
            'users': grouped['total_users'].tolist(),
            'rates': grouped['purchase_rate'].tolist()
        }

    @staticmethod
    def get_time_bins_data(df):
        """F2.3 停留时间与购买关系：双轴增强版 (人数 + 转化率)"""
        if df.empty: 
            return {'time_bins': [], 'rates': [], 'counts': []}
        
        try:
            bins = [0, 5, 10, 20, 30, 45, 60, 1000]
            labels = ['0-5', '5-10', '10-20', '20-30', '30-45', '45-60', '60+']
            
            df_bins = df.copy()
            df_bins['TimeBin'] = pd.cut(df_bins['TimeSpentOnWebsite'], bins=bins, labels=labels, right=False)
            
            # 💡 核心修改：同时聚合 mean (转化率) 和 count (人数)
            grouped = df_bins.groupby('TimeBin', observed=False).agg(
                purchase_rate=('PurchaseStatus', 'mean'),
                user_count=('PurchaseStatus', 'count')
            ).reset_index()
            
            return {
                'time_bins': grouped['TimeBin'].astype(str).tolist(),
                'rates': grouped['purchase_rate'].fillna(0).tolist(),
                'counts': grouped['user_count'].fillna(0).tolist()
            }
        except Exception as e:
            print(f"❌ AnalyticsService.get_time_bins_data 内部错误: {e}")
            return {'time_bins': [], 'rates': [], 'counts': []}

    @staticmethod
    def get_quadrant_scatter(df):
        """F2.3 升级版：四象限气泡图 (X=停留时长, Y=活跃会话, Size=收入, Color=是否购买)"""
        if df.empty: return []

        # 💡 防御性编程：为了前端 ECharts 渲染流畅度与视觉美观，进行最大 800 条的随机抽样
        sample_df = df.sample(n=min(800, len(df)), random_state=42)

        # 拆分为“已购”和“未购”两组数据系列
        buyers = sample_df[sample_df['PurchaseStatus'] == 1]
        non_buyers = sample_df[sample_df['PurchaseStatus'] == 0]

        def format_data(sub_df):
            # 返回格式: [X(时长), Y(会话), Size(收入), 附加属性(满意度)]
            return [
                [
                    round(row['TimeSpentOnWebsite'], 1),
                    round(row['SessionCount'], 1),
                    round(row['AnnualIncome'], 0),
                    round(row['CustomerSatisfaction'], 1)
                ] for _, row in sub_df.iterrows()
            ]

        return [
            {
                'name': '🛍️ 转化成功 (已购)',
                'data': format_data(buyers),
                'itemStyle': {'color': 'rgba(102, 126, 234, 0.7)'} # 马卡龙蓝紫色
            },
            {
                'name': '💨 高潜流失 (未购)',
                'data': format_data(non_buyers),
                'itemStyle': {'color': 'rgba(252, 182, 159, 0.7)'} # 马卡龙粉橙色
            }
        ]

    @staticmethod
    def get_funnel_data(df):
        """F2.4 漏斗转化逻辑"""
        if df.empty: return []
        
        return [
            {'value': len(df), 'name': '全量访问用户'},
            {'value': len(df[df['TimeSpentOnWebsite'] > 10]), 'name': '深度体验 (>10分钟)'},
            {'value': len(df[df['PurchaseStatus'] == 1]), 'name': '完成购买转化'},
            {'value': len(df[(df['PurchaseStatus'] == 1) & (df['NumberOfPurchases'] > 1)]), 'name': '高价值复购群'}
        ]

    @staticmethod
    def get_retention_map(df):
        """F2.5 留存热力图逻辑"""
        if df.empty: return {'x_axis': [], 'y_axis': [], 'data': []}
        
        # 分箱逻辑
        t_bins, t_labels = [0, 2, 5, 8, 20], ['0-2年', '3-5年', '6-8年', '8年以上']
        r_bins, r_labels = [0, 7, 14, 30, 9999], ['7天内', '8-14天', '15-30天', '30天以上']
        
        df_copy = df.copy()
        df_copy['TenureBin'] = pd.cut(df_copy['CustomerTenureYears'], bins=t_bins, labels=t_labels, right=False)
        df_copy['RecencyBin'] = pd.cut(df_copy['LastPurchaseDaysAgo'], bins=r_bins, labels=r_labels, right=False)
        
        pivot = df_copy.pivot_table(
            values='PurchaseStatus', index='TenureBin', columns='RecencyBin', 
            aggfunc='mean', observed=False
        ).fillna(0)
        
        data_series = []
        y_cats, x_cats = list(pivot.index.astype(str)), list(pivot.columns.astype(str))
        for y_idx in range(len(y_cats)):
            for x_idx in range(len(x_cats)):
                data_series.append([x_idx, y_idx, round(float(pivot.iloc[y_idx, x_idx]), 3)])
                
        return {'x_axis': x_cats, 'y_axis': y_cats, 'data': data_series}

    @staticmethod
    def get_loyalty_data(df):
        """新方案：用户价值等级分布 (按购买次数分层)"""
        if df.empty: return []
        
        # 将用户重新定义为三个通俗易懂的等级
        # 0次: 潜客, 1-2次: 新客, 3次+: 老客
        def label_user(row):
            if row['NumberOfPurchases'] == 0: return '潜力挖掘客群'
            if row['NumberOfPurchases'] <= 2: return '重点培育新客'
            return '核心价值老客'
            
        df_copy = df.copy()
        df_copy['UserLevel'] = df_copy.apply(label_user, axis=1)
        
        # 计算每个等级的人数
        counts = df_copy['UserLevel'].value_counts().reset_index()
        counts.columns = ['name', 'value']
        
        return counts.to_dict(orient='records')
    
    @staticmethod
    def get_behavior_radar_data(df):
        """F2.6 方案 A：画像行为指纹雷达 (沉浸、活跃、折扣、满意度、购买力)"""
        if df.empty: return {'segments': [], 'data': [], 'indicators': []}
        
        # 聚合五个核心行为指标
        grouped = df.groupby('CustomerSegment', observed=False).agg(
            avg_time=('TimeSpentOnWebsite', 'mean'),
            avg_session=('SessionCount', 'mean'),
            avg_discount=('DiscountsAvailed', 'mean'),
            avg_sat=('CustomerSatisfaction', 'mean'),
            avg_purchase=('NumberOfPurchases', 'mean')
        ).reset_index()

        # 映射中文标签
        seg_map = {'Regular': '普通用户', 'Premium': '优质用户', 'VIP': '核心会员'}
        
        # 指标定义与极值计算 (💡关键：通过动态 min/max 放大微小差异)
        indicators = []
        cols = [
            ('avg_time', '沉浸度(分钟)'), 
            ('avg_session', '活跃度(会话)'), 
            ('avg_discount', '折扣敏感度'), 
            ('avg_sat', '满意度评分'), 
            ('avg_purchase', '历史购买力')
        ]
        
        for col, name in cols:
            mi, ma = grouped[col].min(), grouped[col].max()
            # 💡 魔法技巧：给极值留出 20% 的呼吸空间，防止图形贴边，同时让差异显眼
            gap = (ma - mi) if ma != mi else 1
            indicators.append({
                'name': name,
                'min': float(max(0, mi - gap * 0.3)),
                'max': float(ma + gap * 0.3)
            })

        data = []
        for _, row in grouped.iterrows():
            data.append({
                'name': seg_map.get(row['CustomerSegment'], row['CustomerSegment']),
                'value': [
                    round(row['avg_time'], 1),
                    round(row['avg_session'], 1),
                    round(row['avg_discount'], 1),
                    round(row['avg_sat'], 1),
                    round(row['avg_purchase'], 1)
                ]
            })
            
        return {'indicators': indicators, 'data': data}

    @staticmethod
    def get_significance_data(df):
        """F2.6 最终方案：行为特征显著性对比 (已购 vs 未购)"""
        if df.empty: return {'categories': [], 'buyers': [], 'non_buyers': []}
        
        # 分组
        buyers = df[df['PurchaseStatus'] == 1]
        non_buyers = df[df['PurchaseStatus'] == 0]
        
        # 定义需要对比的维度及其缩放比例（为了让不同单位的数据能在同一个图表好看）
        # 比如：时长通常是30，会话通常是5，我们需要把它们统一观察
        metrics = [
            ('TimeSpentOnWebsite', '平均时长(分)'),
            ('SessionCount', '活跃会话(次)'),
            ('DiscountsAvailed', '优惠券使用'),
            ('Age', '平均年龄')
        ]
        
        categories = [m[1] for m in metrics]
        buyer_values = [round(buyers[m[0]].mean(), 2) if not buyers.empty else 0 for m in metrics]
        non_buyer_values = [round(non_buyers[m[0]].mean(), 2) if not non_buyers.empty else 0 for m in metrics]
        
        return {
            'categories': categories,
            'buyers': buyer_values,
            'non_buyers': non_buyer_values
        }

    @staticmethod
    def get_radar_data(df):
        """F3.1 用户画像雷达图逻辑"""
        if df.empty: return {'segments': [], 'data': [], 'indicators': []}
        
        grouped = df.groupby('CustomerSegment', observed=False).agg(
            avg_age=('Age', 'mean'),
            avg_income=('AnnualIncome', 'mean'),
            avg_satisfaction=('CustomerSatisfaction', 'mean'),
            purchase_rate=('PurchaseStatus', 'mean'),
            avg_time=('TimeSpentOnWebsite', 'mean')
        ).reset_index()
        
        indicators = []
        cols = [('avg_age','平均年龄'),('avg_income','平均收入'),('avg_satisfaction','满意度'),('purchase_rate','转化率'),('avg_time','停留时间')]
        for col, name in cols:
            mi, ma = grouped[col].min(), grouped[col].max()
            gap = (ma - mi) if ma != mi else 1
            indicators.append({
                'name': name,
                'min': float(max(0, mi - gap * 0.2)),
                'max': float(ma + gap * 0.2)
            })
        return {'segments': grouped['CustomerSegment'].tolist(), 'data': grouped.to_dict(orient='records'), 'indicators': indicators}

    @staticmethod
    def get_cluster_scatter(df):
        """F3.2 聚类散点图抽样逻辑"""
        if df.empty or 'Cluster' not in df.columns: return []
        
        sample_df = df.sample(n=min(1000, len(df)), random_state=42)
        res = []
        for cid in sorted(sample_df['Cluster'].unique()):
            sub = sample_df[sample_df['Cluster'] == cid]
            res.append({
                'name': f'群体 {int(cid) + 1}',
                'data': sub[['PCA_X', 'PCA_Y', 'Age', 'AnnualIncome']].values.tolist()
            })
        return res

    @staticmethod
    def get_category_heat(df):
        """F4.1 品类热度"""
        if df.empty: return {'categories': [], 'counts': []}
        grouped = df.groupby('ProductCategory').size().reset_index(name='count').sort_values(by='count', ascending=False)
        return {'categories': grouped['ProductCategory'].tolist(), 'counts': grouped['count'].tolist()}

    @staticmethod
    def get_discount_data(df):
        """F4.2 折扣敏感度"""
        if df.empty: return {'discount_times': [], 'rates': [], 'counts': []}
        grouped = df.groupby('DiscountsAvailed', observed=False).agg(
            purchase_rate=('PurchaseStatus', 'mean'),
            user_count=('PurchaseStatus', 'count')
        ).reset_index().head(6)
        return {'discount_times': grouped['DiscountsAvailed'].astype(str).tolist(), 'rates': grouped['purchase_rate'].tolist(), 'counts': grouped['user_count'].tolist()}

    @staticmethod
    def get_channel_conversion(df):
        """F4.3 渠道转化气泡图"""
        if df.empty: return {'bubble_data': []}
        grouped = df.groupby('ReferralSource', observed=False).agg(
            purchase_rate=('PurchaseStatus', 'mean'),
            avg_income=('AnnualIncome', 'mean'),
            user_count=('PurchaseStatus', 'count')
        ).reset_index()
        bubble = [[round(r['avg_income'], 2), round(r['purchase_rate'], 4), r['user_count'], r['ReferralSource']] for _, r in grouped.iterrows()]
        return {'bubble_data': bubble}
    
    @staticmethod
    def get_category_pareto_data(df):
        """F4.4 品类帕累托分析 (累计贡献度)"""
        if df.empty: return {'categories': [], 'counts': [], 'cum_percent': []}
        
        # 1. 统计并排序
        grouped = df.groupby('ProductCategory').size().reset_index(name='count').sort_values(by='count', ascending=False)
        total = grouped['count'].sum()
        
        # 2. 计算累计百分比
        grouped['cum_sum'] = grouped['count'].cumsum()
        grouped['cum_percent'] = (grouped['cum_sum'] / total * 100).round(2)
        
        # 3. 中文映射
        cat_map = {'Fashion': '服饰', 'Electronics': '电子', 'Furniture': '家居', 'Groceries': '生鲜', 'Sports': '运动', 'Kitchen': '厨具'}
        
        return {
            'categories': [cat_map.get(c, c) for c in grouped['ProductCategory']],
            'counts': grouped['count'].tolist(),
            'cum_percent': grouped['cum_percent'].tolist()
        }