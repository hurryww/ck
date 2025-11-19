-- 创建数据库（如果尚未创建）
CREATE DATABASE IF NOT EXISTS lingke_warehouse CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE lingke_warehouse;

-- 库存批次表（每次入库产生一个批次；批次数量可以 >1）
CREATE TABLE IF NOT EXISTS inventory_batches (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_type VARCHAR(200) NOT NULL,
  brand VARCHAR(200) NOT NULL,
  model VARCHAR(200) NOT NULL,
  purchase_price DECIMAL(15,2) NOT NULL,
  contract_no VARCHAR(200),
  quantity INT NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_device (device_type, brand, model)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 出库记录表（保留历史）
CREATE TABLE IF NOT EXISTS outbound_records (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  batch_id BIGINT,
  device_type VARCHAR(200) NOT NULL,
  brand VARCHAR(200) NOT NULL,
  model VARCHAR(200) NOT NULL,
  purchase_price DECIMAL(15,2) NOT NULL,
  contract_no VARCHAR(200),
  quantity INT NOT NULL,
  outbound_price DECIMAL(15,2) NOT NULL,
  profit DECIMAL(15,2) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_out_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;