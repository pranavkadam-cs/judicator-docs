// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title DocumentNotary
 * @notice Vigil.OS — Immutable document hash registry on Ethereum.
 *         Anchors SHA-256 document hashes permanently on-chain.
 * @dev Deploy to Ethereum Sepolia testnet via Hardhat or Remix IDE
 *      After deployment, copy the contract address to VITE_CONTRACT_ADDRESS in .env
 */
contract DocumentNotary {
    // ─── Structs ──────────────────────────────────────────────────

    struct NotaryRecord {
        bytes32 sha256Hash;       // SHA-256 hash of the document (as bytes32)
        string  documentId;       // Vigil.OS internal document ID
        string  documentName;     // Human-readable document name
        address notarizedBy;      // Ethereum wallet address that notarized
        uint256 timestamp;        // Unix timestamp of notarization
        bool    exists;           // Guard flag — always true once set
    }

    struct AccessGrant {
        address recipient;        // Wallet / entity granted access
        bytes32 documentHash;     // Target document SHA-256 hash
        uint8   permissions;      // 1 = VIEW, 2 = DOWNLOAD
        uint256 validUntil;       // Unix timestamp (0 = indefinite)
        bool    revoked;          // Revocation flag
        address grantedBy;        // Authorizing officer wallet
        uint256 grantedAt;        // Timestamp when share was created
    }

    // ─── State ────────────────────────────────────────────────────

    /// @dev sha256Hash => NotaryRecord
    mapping(bytes32 => NotaryRecord) private _records;

    /// @dev documentId => sha256Hash
    mapping(string => bytes32) private _docToHash;

    /// @dev All notarized hashes in order
    bytes32[] private _allHashes;

    /// @dev sha256Hash => recipient => AccessGrant
    mapping(bytes32 => mapping(address => AccessGrant)) public documentAccess;

    address public immutable owner;

    // ─── Events ───────────────────────────────────────────────────

    event DocumentNotarized(
        bytes32 indexed sha256Hash,
        string  indexed documentId,
        string          documentName,
        address indexed notarizedBy,
        uint256         timestamp
    );

    event DocumentShared(
        bytes32 indexed documentHash,
        address indexed recipient,
        address indexed grantedBy,
        uint8           permissions,
        uint256         validUntil
    );

    event ShareRevoked(
        bytes32 indexed documentHash,
        address indexed recipient,
        address indexed revokedBy
    );

    // ─── Errors ───────────────────────────────────────────────────

    error AlreadyNotarized(bytes32 sha256Hash);

    // ─── Constructor ──────────────────────────────────────────────

    constructor() {
        owner = msg.sender;
    }

    // ─── Write Functions ──────────────────────────────────────────

    function notarize(
        bytes32 sha256Hash,
        string calldata documentId,
        string calldata documentName
    ) external {
        if (_records[sha256Hash].exists) {
            revert AlreadyNotarized(sha256Hash);
        }
        _records[sha256Hash] = NotaryRecord({
            sha256Hash:   sha256Hash,
            documentId:   documentId,
            documentName: documentName,
            notarizedBy:  msg.sender,
            timestamp:    block.timestamp,
            exists:       true
        });
        _docToHash[documentId] = sha256Hash;
        _allHashes.push(sha256Hash);
        emit DocumentNotarized(sha256Hash, documentId, documentName, msg.sender, block.timestamp);
    }

    /**
     * @notice Authorize an entity / address to access a notarized evidence docket.
     * @param sha256Hash SHA-256 digest of the target record.
     * @param recipient Ethereum wallet address of the receiving investigator/court officer.
     * @param permissions 1 = VIEW, 2 = DOWNLOAD
     * @param validUntil Unix timestamp expiry (0 for non-expiring grant).
     */
    function grantDocumentAccess(
        bytes32 sha256Hash,
        address recipient,
        uint8 permissions,
        uint256 validUntil
    ) external {
        if (!_records[sha256Hash].exists) {
            revert("Document not notarized");
        }
        require(msg.sender == _records[sha256Hash].notarizedBy, "Only document notarizer");
        require(recipient != address(0), "Invalid recipient address");
        require(permissions == 1 || permissions == 2, "Invalid permission level");

        documentAccess[sha256Hash][recipient] = AccessGrant({
            recipient: recipient,
            documentHash: sha256Hash,
            permissions: permissions,
            validUntil: validUntil,
            revoked: false,
            grantedBy: msg.sender,
            grantedAt: block.timestamp
        });

        emit DocumentShared(sha256Hash, recipient, msg.sender, permissions, validUntil);
    }

    /**
     * @notice Revoke previously granted document access immediately.
     */
    function revokeDocumentAccess(bytes32 sha256Hash, address recipient) external {
        AccessGrant storage grant = documentAccess[sha256Hash][recipient];
        require(grant.recipient != address(0), "No active grant found");
        require(msg.sender == _records[sha256Hash].notarizedBy, "Only document notarizer");
        require(!grant.revoked, "Grant already revoked");

        grant.revoked = true;
        emit ShareRevoked(sha256Hash, recipient, msg.sender);
    }

    // ─── Read Functions ───────────────────────────────────────────

    function verify(bytes32 sha256Hash)
        external
        view
        returns (bool exists, string memory documentId, string memory documentName, address notarizedBy, uint256 timestamp)
    {
        NotaryRecord storage r = _records[sha256Hash];
        return (r.exists, r.documentId, r.documentName, r.notarizedBy, r.timestamp);
    }

    function getHashByDocId(string calldata documentId) external view returns (bytes32) {
        return _docToHash[documentId];
    }

    function totalNotarized() external view returns (uint256) {
        return _allHashes.length;
    }

    function getHashes(uint256 offset, uint256 limit) external view returns (bytes32[] memory) {
        uint256 total = _allHashes.length;
        if (offset >= total) return new bytes32[](0);
        uint256 end = offset + limit > total ? total : offset + limit;
        bytes32[] memory result = new bytes32[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            result[i - offset] = _allHashes[i];
        }
        return result;
    }

    /**
     * @notice Cryptographically verify whether a recipient has active, unexpired clearance for a document.
     */
    function hasValidAccess(bytes32 sha256Hash, address recipient, uint8 requiredPermission)
        external
        view
        returns (bool)
    {
        AccessGrant memory grant = documentAccess[sha256Hash][recipient];
        if (grant.revoked || grant.recipient == address(0)) return false;
        if (grant.validUntil > 0 && block.timestamp > grant.validUntil) return false;
        return (grant.permissions >= requiredPermission);
    }

    /**
     * @notice Fetch full details of an access grant.
     */
    function getAccessGrant(bytes32 sha256Hash, address recipient)
        external
        view
        returns (
            address grantee,
            uint8 permissions,
            uint256 validUntil,
            bool revoked,
            address grantedBy,
            uint256 grantedAt
        )
    {
        AccessGrant storage grant = documentAccess[sha256Hash][recipient];
        return (
            grant.recipient,
            grant.permissions,
            grant.validUntil,
            grant.revoked,
            grant.grantedBy,
            grant.grantedAt
        );
    }
}
