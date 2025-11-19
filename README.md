# 凌科仓库管理系统（单机版）

简介：
- Electron + Express + MySQL 的本地桌面应用。
- 支持入库、出库、库存报表、出库报表、搜索、历史项自动选择、自动刷新、打包为桌面程序。

先决条件：
1. 本地安装 Node.js（建议 18+）和 npm/yarn。
2. 本地安装并运行 MySQL（或 MariaDB）。
3. 创建数据库（例如 `lingke_warehouse`），并在 `config.json` 中配置连接信息，或修改 `db.js` 中默认配置。

快速开始（开发环境）：
1. 将项目文件复制到本地目录。
2. 复制一份配置文件：
   - `cp config.json.example config.json`，并修改为你的 MySQL 连接信息（user/password/database）。
3. 导入数据库结构：
   - 在 MySQL 中执行 `db.sql`，或运行：`mysql -u root -p lingke_warehouse < db.sql`
4. 安装依赖：
   - npm install
5. 运行：
   - npm run start
   - 或开发模式：npm run dev
6. 程序会自动在 Electron 窗口中打开（http://localhost:3000）。

打包为可执行文件（示例）：
1. 安装 electron-builder（已在 devDependencies）：
   - npm install
2. 运行：
   - npm run dist
3. 打包产物在 `dist/` 下（根据平台不同生成 .exe / .dmg / AppImage）。

注意事项与扩展建议：
- 此版本使用本地 MySQL，确保 MySQL 服务可用。也可以改为使用 SQLite（更便于完全单机无需 MySQL）但你要求使用 MySQL，因此示例使用 MySQL。
- 出库实现为“选择批次并填写数量”，支持部分出库和整批出库；整批出库会自动删除该批次。
- 前端用 Bootstrap 和简单 JS 实现；你可以替换为 Vue/React/Ant Design 以获得更漂亮的 UI。
- 可扩展：添加用户认证、导出报表为 Excel、按日期/合同筛选报表、导入CSV入库等。

如果你需要：
- 我可以把界面换成更精致的 Ant Design React + Electron 模板；
- 或改为 Python + PyQt 打包为 exe；
- 或把数据从 MySQL 改成内置 SQLite（更易于“真正单机”发布）；

告诉我你更偏好哪种 UI 风格（简洁/深色/企业风格）或是否需要把 MySQL 换成 SQLite，我可以把代码调整并生成打包好的可执行文件（需要你提供打包平台信息）。