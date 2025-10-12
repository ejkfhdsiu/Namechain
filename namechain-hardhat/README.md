# NameChain Hardhat (FHEVM)

## 安装

```bash
npm i
```

## 编译

```bash
npm run build
```

## 环境变量

使用 hardhat vars 设置：

```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY
npx hardhat vars set ETHERSCAN_API_KEY
```

## 部署到本地/Hardhat

```bash
npm run deploy:localhost
```

## 部署到 Sepolia

```bash
npm run deploy:sepolia
```

部署结果将位于 `deployments/` 目录。

