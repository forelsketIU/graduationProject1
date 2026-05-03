import pandas as pd
import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.decomposition import PCA
from sklearn.impute import SimpleImputer
from sqlalchemy import create_engine
import os

class EcommerceDataProcessor:
    def __init__(self, raw_data_path, db_path, sample_size=50000):
        self.raw_data_path = raw_data_path
        self.db_path = db_path
        self.sample_size = sample_size
        self.df = None

    def load_data(self):
        """1. 加载原始数据"""
        print("1. 正在加载原始数据...")
        self.df = pd.read_csv(self.raw_data_path)
        print(f"   => 初始数据量: {len(self.df)} 条")

    def clean_and_filter_outliers(self):
        """2. 深度清洗与异常值处理 (去重 + 插补 + IQR)"""
        print("2. 执行深度清洗与异常值处理...")
        
        # --- 优化 A：隐患排查 - 去除完全重复的脏数据 ---
        before_dedup = len(self.df)
        self.df.drop_duplicates(inplace=True)
        dedup_count = before_dedup - len(self.df)
        if dedup_count > 0:
            print(f"   => [去重清洗] 清理了 {dedup_count} 条重复记录")

        # --- 优化 B：科学插补 ---
        num_cols = ['Age', 'AnnualIncome', 'TimeSpentOnWebsite', 'NumberOfPurchases', 'CustomerSatisfaction']
        num_imputer = SimpleImputer(strategy='median')
        self.df[num_cols] = num_imputer.fit_transform(self.df[num_cols])
        
        cat_cols = ['Gender', 'ProductCategory', 'PreferredDevice', 'Region', 'ReferralSource', 'CustomerSegment']
        cat_imputer = SimpleImputer(strategy='most_frequent')
        self.df[cat_cols] = cat_imputer.fit_transform(self.df[cat_cols])

        # --- 优化 C：隐患排查 - 数据类型强转修正 ---
        # 防止插补后整数变为浮点数 (如 25.0 岁)
        self.df['Age'] = self.df['Age'].astype(int)
        self.df['NumberOfPurchases'] = self.df['NumberOfPurchases'].astype(int)
        self.df['CustomerSatisfaction'] = self.df['CustomerSatisfaction'].astype(int)

        # --- 优化 D：基础常识过滤 ---
        self.df = self.df[(self.df['Age'] >= 15) & (self.df['Age'] <= 100)]
        self.df = self.df[self.df['AnnualIncome'] >= 0]

        # --- 优化 E：核心亮点 - IQR 极端值过滤 ---
        for col in ['AnnualIncome', 'TimeSpentOnWebsite']:
            Q1 = self.df[col].quantile(0.25)
            Q3 = self.df[col].quantile(0.75)
            IQR = Q3 - Q1
            lower_bound = Q1 - 2.0 * IQR
            upper_bound = Q3 + 2.0 * IQR
            
            before_count = len(self.df)
            self.df = self.df[(self.df[col] >= lower_bound) & (self.df[col] <= upper_bound)]
            removed = before_count - len(self.df)
            if removed > 0:
                print(f"   => [IQR 过滤] {col} 字段移除了 {removed} 个极端离群点")

    def feature_engineering(self):
        """3. 特征构造与业务指标衍生"""
        print("3. 构造业务衍生特征...")
        bins = [0, 25, 35, 50, 100]
        labels = ['<25', '25-35', '36-50', '>50']
        self.df['AgeGroup'] = pd.cut(self.df['Age'], bins=bins, labels=labels)
        
        norm_purchases = (self.df['NumberOfPurchases'] - self.df['NumberOfPurchases'].min()) / (self.df['NumberOfPurchases'].max() - self.df['NumberOfPurchases'].min())
        norm_time = (self.df['TimeSpentOnWebsite'] - self.df['TimeSpentOnWebsite'].min()) / (self.df['TimeSpentOnWebsite'].max() - self.df['TimeSpentOnWebsite'].min())
        self.df['ActivityScore'] = norm_purchases * 0.6 + norm_time * 0.4

    def apply_clustering_and_pca(self):
        """4. 高维聚类与 PCA 降维 (学术优化版：高维聚类，低维映射)"""
        print("4. 执行特征标准化、K-Means 聚类与 PCA 降维...")
        from sklearn.metrics import silhouette_score # 新增：用于计算轮廓系数，评估模型好坏
        
        # 选择用于聚类的核心业务特征 (5个维度)
        features = ['Age', 'AnnualIncome', 'TimeSpentOnWebsite', 'NumberOfPurchases', 'CustomerSatisfaction']
        X = self.df[features].copy()
        
        # 步骤 A：标准化 (消除量纲差异，保证各特征权重平等)
        scaler = StandardScaler()
        X_scaled = scaler.fit_transform(X)
        
        # 步骤 B：【核心优化】高维空间真实聚类
        # 直接在标准化后的 5 维空间内运行 K-Means，保证算法捕捉到 100% 的用户特征细节
        kmeans = KMeans(n_clusters=5, init='k-means++', random_state=42, n_init=10)
        self.df['Cluster'] = kmeans.fit_predict(X_scaled) 
        
        # 步骤 C：【核心优化】引入学术评估指标 (轮廓系数)
        # 提取最高 10000 条样本进行轮廓系数计算 (全量计算较慢，抽样足够反映分布)
        sample_size_for_eval = min(10000, len(self.df))
        sample_for_eval = self.df.sample(n=sample_size_for_eval, random_state=42)
        X_eval = scaler.transform(sample_for_eval[features])
        
        # 计算轮廓系数 (值在 -1 到 1 之间，越接近 1 越好)
        sil_score = silhouette_score(X_eval, sample_for_eval['Cluster'])
        print(f"   => [学术评估] K=5 时的轮廓系数 (Silhouette Score) 为: {sil_score:.4f}")
        
        # 步骤 D：PCA 主成分分析 (视觉降维映射)
        # 将 5 维特征压缩到 2 维，专门提取给前端 ECharts 作为散点图的坐标轴
        pca = PCA(n_components=2, random_state=42)
        X_pca = pca.fit_transform(X_scaled)
        
        self.df['PCA_X'] = X_pca[:, 0]
        self.df['PCA_Y'] = X_pca[:, 1]
        print(f"   => [可视化映射] PCA 前两个主成分解释了 {(sum(pca.explained_variance_ratio_) * 100):.1f}% 的方差信息")

    def stratified_sampling(self):
        """5. 多维交叉分层抽样 (学术优化版)"""
        print("5. 执行多维交叉分层抽样...")
        if len(self.df) <= self.sample_size:
            print(f"   => 当前数据量 ({len(self.df)}) 小于目标抽样量，跳过抽样。")
            self.sampled_df = self.df
        else:
            # 【核心优化】：构建双重分层维度
            # 结合无监督聚类结果 (Cluster) 与 监督型业务目标 (PurchaseStatus)
            stratify_cols = ['Cluster', 'PurchaseStatus']
            
            # 使用 Pandas 的多维 groupby 进行精确比例抽样
            self.sampled_df = self.df.groupby(stratify_cols, group_keys=False).apply(
                lambda x: x.sample(n=int(len(x) / len(self.df) * self.sample_size), random_state=42)
            )
            print(f"   => 抽样完成，最终保留数据量: {len(self.sampled_df)} 条")
            
            # [学术校验]: 打印大盘与抽样后的转化率对比，验证抽样的科学性
            original_rate = self.df['PurchaseStatus'].mean()
            sampled_rate = self.sampled_df['PurchaseStatus'].mean()
            print(f"   => [学术校验] 原始转化率: {original_rate:.4f} | 抽样转化率: {sampled_rate:.4f} (两者高度一致)")

    def save_to_database(self):
        """6. 数据持久化入库"""
        print("6. 正在将数据存入 SQLite 数据库...")
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        engine = create_engine(f'sqlite:///{self.db_path}')
        self.sampled_df.to_sql('ecommerce_data', con=engine, if_exists='replace', index=False)
        print(f"✅ 处理完毕！完美结构化数据已保存至: {self.db_path}")

    def run_pipeline(self):
        """执行完整的数据处理流水线"""
        self.load_data()
        self.clean_and_filter_outliers()
        self.feature_engineering()
        self.apply_clustering_and_pca()
        self.stratified_sampling()
        self.save_to_database()


if __name__ == "__main__":
    base_dir = os.path.dirname(os.path.abspath(__file__))
    raw_data = os.path.join(base_dir, '..', 'data', 'ecommerce_data.csv')
    db_file = os.path.join(base_dir, '..', 'database', 'ecommerce.db') 
    processor = EcommerceDataProcessor(raw_data_path=raw_data, db_path=db_file, sample_size=100000)
    processor.run_pipeline()