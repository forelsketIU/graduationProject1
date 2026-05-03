import os
import pandas as pd
from config import Config
from sqlalchemy import create_engine

class DataRepository:
    """
    数据访问层 (Repository Layer)
    封装所有底层数据源操作，使上层业务无需关心数据从哪来
    """
    _df = None
    _engine = create_engine(Config.SQLALCHEMY_DATABASE_URI)

    @classmethod
    def load_all_data(cls):
        """核心加载方法：一次性读入内存"""
        if cls._df is None:
            print(f"🗄️ Repository: 正在同步内存数据自 {Config.DB_PATH}")
            # 未来若更换为 MySQL，只需在此修改连接字符串和查询语句
            cls._df = pd.read_sql("SELECT * FROM ecommerce_data", con=cls._engine)
        return cls._df

    @classmethod
    def get_filtered_dataset(cls, filters):
        """核心筛选方法：提供独立的数据副本"""
        df = cls.load_all_data().copy()
        
        # 封装筛选映射关系
        mapping = {
            'gender': 'Gender',
            'region': 'Region',
            'age_group': 'AgeGroup',
            'category': 'ProductCategory'
        }
        
        for key, col in mapping.items():
            if filters.get(key):
                # 增强鲁棒性：转为字符串进行匹配
                df = df[df[col].astype(str) == str(filters[key])]
        
        return df

    @classmethod
    def get_global_metrics(cls):
        """获取全站静态基准指标 (大盘基准)"""
        df = cls.load_all_data()
        # 计算买过东西的人
        buyers = df[df['PurchaseStatus'] == 1]
        # 复购率：买过的人里，购买次数大于1的比例
        rep_rate = float(len(buyers[buyers['NumberOfPurchases'] > 1]) / len(buyers)) if len(buyers) > 0 else 0.0
        
        return {
            'total_users': int(len(df)),
            'purchase_rate': float(df['PurchaseStatus'].mean()),
            'avg_satisfaction': float(df['CustomerSatisfaction'].mean()),
            'avg_time': float(df['TimeSpentOnWebsite'].mean()),
            'repurchase_rate': rep_rate,               # [新增] 大盘复购率
            'avg_session': float(df['SessionCount'].mean()) # [新增] 大盘客均会话
        }