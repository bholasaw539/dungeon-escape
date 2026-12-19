// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

/// @dev 6-decimal mock USDC with free mint/burn.
contract DEMockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external {
        _burn(from, amount);
    }
}

abstract contract DungeonEscapeTestBase is Test {
    DEMockUSDC internal usdc;
    DungeonEscape internal game;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal keeper = makeAddr("keeper");
    address internal funder = makeAddr("funder");

    uint256 internal constant MIN_STAKE = 100_000;
    uint256 internal constant MAX_STAKE = 5_000_000;
    uint256 internal constant STAKE = 1_000_000; // 1 USDC
    uint256 internal constant VAULT = 1_000_000_000; // 1000 USDC

    uint8 internal constant TRAPPED = 0;
    uint8 internal constant CASHED_OUT = 1;
    uint8 internal constant ESCAPED = 2;
    uint8 internal constant ABANDONED_PAID = 3;
    uint8 internal constant REFUNDED = 4;

    // Mirror of contract events for vm.expectEmit.
    event RunStarted(address indexed player, uint32 indexed runId, uint256 stake);
    event DoorPicked(address indexed player, uint32 indexed runId, uint8 room, uint8 door, uint64 pickBlock);
    event RoomResolved(
        address indexed player, uint32 indexed runId, uint8 room, uint8 door, uint8 trapDoor, bool survived, bool expired
    );
    event RunEnded(address indexed player, uint32 indexed runId, uint8 roomsCleared, uint256 payout, uint8 outcome);
    event VaultFunded(address indexed from, uint256 amount);
    event StakeLimitsUpdated(uint256 minStake, uint256 maxStake);

    function setUp() public virtual {
        vm.roll(1000);
        vm.warp(1_700_000_000);
        usdc = new DEMockUSDC();
        game = new DungeonEscape(address(usdc), owner, MIN_STAKE, MAX_STAKE);
        _fundVault(VAULT);
    }

    // ---------------------------------------------------------------- helpers

    function _fundVault(uint256 amount) internal {
        usdc.mint(funder, amount);
        vm.startPrank(funder);
        usdc.approve(address(game), amount);
        game.fundVault(amount);
        vm.stopPrank();
    }

    function _enter(address p, uint256 stake) internal {
        usdc.mint(p, stake);
        vm.startPrank(p);
        usdc.approve(address(game), stake);
        game.enter(stake);
        vm.stopPrank();
    }

    /// @dev Commit a door that is deterministically safe (or a trap) and roll one block so it can resolve.
    ///      Probes the trap door via snapshot, then re-picks at the identical block.
    function _pick(address p, bool safe) internal {
        uint256 b = block.number;
        uint256 t = block.timestamp;
        uint256 snap = vm.snapshotState();
        vm.prank(p);
        game.pick(1);
        vm.roll(b + 1);
        (, uint8 trap,) = game.pendingState(p);
        vm.revertToState(snap);
        vm.roll(b);
        vm.warp(t);
        uint8 door = safe ? (trap == 1 ? 2 : 1) : trap;
        vm.prank(p);
        game.pick(door);
        vm.roll(b + 1);
    }

    /// @dev n safe picks; the last pick stays pending (resolves on cashOut / settle / next pick).
    function _pickSafeN(address p, uint256 n) internal {
        for (uint256 i; i < n; ++i) {
            _pick(p, true);
        }
    }

    function _runOf(address p)
        internal
        view
        returns (uint128 stake, uint64 pickBlock, uint40 lastAction, uint32 runId, uint8 cleared, uint8 pendingDoor, bool active)
    {
        return game.runs(p);
    }

    function _active(address p) internal view returns (bool a) {
        (,,,,,, a) = game.runs(p);
    }

    function _cleared(address p) internal view returns (uint8 c) {
        (,,,, c,,) = game.runs(p);
    }

    function _runId(address p) internal view returns (uint32 id) {
        (,,, id,,,) = game.runs(p);
    }

    function _deepest(address p) internal view returns (uint8 d) {
        (,, d,,) = game.stats(p);
    }

    function _bps(uint8 n) internal pure returns (uint256) {
        uint256[8] memory m = [uint256(0), 14000, 21000, 31500, 47000, 70500, 106000, 159000];
        return m[n];
    }
}
