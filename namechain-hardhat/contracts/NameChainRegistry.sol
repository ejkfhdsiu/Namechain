// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @title NameChain Registry (FHEVM)
/// @notice 使用 ERC721 表达域名所有权；演示性集成 FHE（存储 priceEnc/totalYearsEnc），业务逻辑用明文以保证可用性。
contract NameChainRegistry is SepoliaConfig, ERC721, Ownable, ReentrancyGuard {
    struct NameData {
        uint64 registeredAt;
        uint64 expiresAt; // 明文，便于前端直接展示
        bool listed; // 明文，便于前端/购买校验
        uint256 price; // 明文，购买时进行校验与结算
        // FHE 演示字段：
        euint32 priceEnc; // 上架时同时保存加密版价格，用于前端解密展示
        euint32 totalYearsEnc; // 累计年限（加密），用于前端解密展示
        uint16 suffixId;
    }

    mapping(bytes32 => NameData) private _names;
    mapping(uint256 => string) private _tokenName;

    mapping(uint16 => string) public suffixes; // id => suffix value
    mapping(string => uint16) public suffixIdByValue;
    uint16 public suffixCount;

    address public treasury;
    uint256 public registrationFee;
    uint256 public renewalFeePerYear;
    uint16 public tradeFeeBps;

    event NameRegistered(bytes32 indexed nameHash, string name, uint16 suffixId, address indexed owner, uint256 indexed tokenId, uint256 feePaid);
    event NameRenewed(bytes32 indexed nameHash, uint64 newExpiresAt, uint256 feePaid);
    event NameListed(bytes32 indexed nameHash, uint256 price);
    event NameUnlisted(bytes32 indexed nameHash);
    event NamePurchased(bytes32 indexed nameHash, address indexed buyer, uint256 price, uint256 feeToTreasury);

    constructor(address _treasury) ERC721("NameChain", "NAME") Ownable(msg.sender) {
        require(_treasury != address(0), "treasury=0");
        treasury = _treasury;
        registrationFee = 0.01 ether;
        renewalFeePerYear = 0.005 ether;
        tradeFeeBps = 100; // 1%

        _addSuffix(".chain");
        _addSuffix(".meta");
        _addSuffix(".dao");
    }

    function setTreasury(address t) external onlyOwner { require(t != address(0), "t=0"); treasury = t; }
    function setRegistrationFee(uint256 f) external onlyOwner { registrationFee = f; }
    function setRenewalFeePerYear(uint256 f) external onlyOwner { renewalFeePerYear = f; }
    function setTradeFeeBps(uint16 bps) external onlyOwner { tradeFeeBps = bps; }
    function addSuffix(string memory sfx) external onlyOwner { _addSuffix(sfx); }

    function registerName(string calldata name, string calldata suffix) external payable nonReentrant {
        (bytes32 nameHash, uint16 sfxId) = _normalizeAndHash(name, suffix);
        require(_ownerOrZero(uint256(nameHash)) == address(0), "taken");
        require(msg.value >= registrationFee, "fee");

        _safeMint(msg.sender, uint256(nameHash));
        _tokenName[uint256(nameHash)] = string.concat(_lower(name), suffix);

        uint64 nowTs = uint64(block.timestamp);
        NameData storage nd = _names[nameHash];
        nd.registeredAt = nowTs;
        nd.expiresAt = nowTs + 365 days;
        nd.listed = false;
        nd.price = 0;
        nd.priceEnc = FHE.asEuint32(0);
        nd.totalYearsEnc = FHE.asEuint32(1 * 365); // 初始一年（按天）
        nd.suffixId = sfxId;

        (bool ok, ) = treasury.call{value: msg.value}("");
        require(ok, "treasury");

        emit NameRegistered(nameHash, _tokenName[uint256(nameHash)], sfxId, msg.sender, uint256(nameHash), msg.value);
    }

    // yearsEnc 为加密的续费年限，yearsPlain 为同一数值的明文（合约用于结算与更新明文到期时间）。
    function renewName(string calldata name, string calldata suffix, externalEuint32 yearsEnc, bytes calldata proof, uint32 yearsPlain) external payable nonReentrant {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        require(ownerOf(uint256(nameHash)) == msg.sender, "not owner");
        require(yearsPlain > 0 && yearsPlain <= 100, "years");
        require(msg.value >= renewalFeePerYear * yearsPlain, "renew fee");

        NameData storage nd = _names[nameHash];
        // FHE 演示：累计加密年限
        euint32 incYearsEnc = FHE.fromExternal(yearsEnc, proof);
        nd.totalYearsEnc = FHE.add(nd.totalYearsEnc, FHE.mul(incYearsEnc, FHE.asEuint32(365)));

        // 业务逻辑：更新明文到期时间
        nd.expiresAt += uint64(yearsPlain) * 365 days;

        (bool ok, ) = treasury.call{value: msg.value}("");
        require(ok, "treasury");

        emit NameRenewed(nameHash, nd.expiresAt, msg.value);
    }

    // 上架：pricePlain 用于业务逻辑；priceEnc 用于前端演示解密
    function listName(string calldata name, string calldata suffix, uint256 pricePlain, externalEuint32 priceEncExternal, bytes calldata proof) external nonReentrant {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        require(ownerOf(uint256(nameHash)) == msg.sender, "not owner");
        require(pricePlain > 0, "price");

        NameData storage nd = _names[nameHash];
        nd.price = pricePlain;
        nd.priceEnc = FHE.fromExternal(priceEncExternal, proof);
        nd.listed = true;

        emit NameListed(nameHash, pricePlain);
    }

    function cancelListing(string calldata name, string calldata suffix) public nonReentrant {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        require(ownerOf(uint256(nameHash)) == msg.sender, "not owner");
        NameData storage nd = _names[nameHash];
        nd.listed = false;
        emit NameUnlisted(nameHash);
    }

    function buyName(string calldata name, string calldata suffix) external payable nonReentrant {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        uint256 tokenId = uint256(nameHash);
        address seller = ownerOf(tokenId);
        require(seller != address(0), "not-exist");
        require(seller != msg.sender, "self-purchase");

        NameData storage nd = _names[nameHash];
        require(nd.listed, "not listed");
        require(nd.price > 0 && msg.value >= nd.price, "price");

        nd.listed = false;

        uint256 fee = (nd.price * tradeFeeBps) / 10000;
        uint256 sellerProceeds = nd.price - fee;

        (bool okT, ) = treasury.call{value: fee}("");
        require(okT, "treasury");
        (bool okS, ) = seller.call{value: sellerProceeds}("");
        require(okS, "seller");

        uint256 refund = msg.value - nd.price;
        if (refund > 0) {
            (bool okR, ) = msg.sender.call{value: refund}("");
            require(okR, "refund");
        }

        _safeTransfer(seller, msg.sender, tokenId, "");
        emit NamePurchased(nameHash, msg.sender, nd.price, fee);
    }

    // ------------------- 查询 -------------------
    function ownerOfName(string calldata name, string calldata suffix) external view returns (address) {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        return _ownerOrZero(uint256(nameHash));
    }

    function getNameInfo(string calldata name, string calldata suffix) external view returns (
        address owner,
        string memory fullName,
        uint64 registeredAt,
        uint64 expiresAt,
        bool listed,
        uint256 price,
        uint16 suffixId
    ) {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        owner = _ownerOrZero(uint256(nameHash));
        fullName = _tokenName[uint256(nameHash)];
        NameData storage nd = _names[nameHash];
        registeredAt = nd.registeredAt;
        expiresAt = nd.expiresAt;
        listed = nd.listed;
        price = nd.price;
        suffixId = nd.suffixId;
    }

    // FHE 演示：返回加密价格/累计天数句柄，供前端 Relayer SDK 解密
    function getEncryptedPrice(string calldata name, string calldata suffix) external view returns (euint32) {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        return _names[nameHash].priceEnc;
    }

    function getEncryptedTotalDays(string calldata name, string calldata suffix) external view returns (euint32) {
        (bytes32 nameHash, ) = _normalizeAndHash(name, suffix);
        return _names[nameHash].totalYearsEnc;
    }

    // ------------------- 内部/工具 -------------------
    function _addSuffix(string memory sfx) internal {
        require(bytes(sfx).length > 0, "sfx");
        require(suffixIdByValue[sfx] == 0, "dup");
        suffixCount += 1;
        suffixes[suffixCount] = sfx;
        suffixIdByValue[sfx] = suffixCount;
    }

    function _normalizeAndHash(string memory name, string memory suffix) internal view returns (bytes32, uint16) {
        require(bytes(name).length > 0 && bytes(name).length <= 20, "len");
        string memory lowerName = _lower(name);
        require(bytes(suffix).length > 0, "sfx");
        uint16 sid = suffixIdByValue[suffix];
        require(sid != 0, "sfx!allowed");
        string memory fullName = string.concat(lowerName, suffix);
        return (keccak256(bytes(fullName)), sid);
    }

    function _lower(string memory s) internal pure returns (string memory) {
        bytes memory b = bytes(s);
        for (uint256 i = 0; i < b.length; i++) {
            uint8 c = uint8(b[i]);
            if (c >= 65 && c <= 90) {
                b[i] = bytes1(c + 32);
            }
        }
        return string(b);
    }

    function _ownerOrZero(uint256 tokenId) internal view returns (address) {
        try this.ownerOf(tokenId) returns (address o) {
            return o;
        } catch {
            return address(0);
        }
    }
}
