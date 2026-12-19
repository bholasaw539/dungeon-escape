// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// TESTNET ONLY: testnet-grade randomness using a future blockhash; for mainnet use a VRF.
// Block producers can influence outcomes. This is not manipulation-resistant randomness.

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title Dungeon Escape
/// @notice Stake six-decimal USDC, clear up to seven rooms, or cash out between rooms.
/// @dev Uses the ERC-20 view of USDC on Arc Testnet, not native value. The vault has no withdrawal function.
///      Assumes the constructor token is genuine, non-rebasing, non-fee-on-transfer USDC.
contract DungeonEscape is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;

    uint8 public constant ROOMS = 7;
    uint8 public constant DOORS = 3;
    uint256 public constant REVEAL_WINDOW = 240;
    uint256 public constant IDLE_TIMEOUT = 1 days;

    enum Outcome { TRAPPED, CASHED_OUT, ESCAPED, ABANDONED_PAID, REFUNDED }

    struct Run {
        uint128 stake;
        uint64 pickBlock;
        uint40 lastAction;
        uint32 runId;
        uint8 cleared;
        uint8 pendingDoor;
        bool active;
    }

    struct PlayerStats {
        uint32 runs;
        uint32 escapes;
        uint8 deepest;
        uint128 wagered;
        uint128 won;
    }

    struct Legend {
        address player;
        uint128 payout;
        uint8 rooms;
        uint40 at;
    }

    IERC20 public immutable usdc;
    uint256 public minStake;
    uint256 public maxStake;
    uint32 public runCounter;
    uint256 public reservedPayouts;
    uint256 public totalRuns;
    uint256 public totalWagered;
    uint256 public totalPaidOut;
    uint256 public totalEscapes;

    mapping(address => Run) public runs;
    mapping(address => PlayerStats) public stats;
    Legend[10] private _legends;

    error ZeroAddress();
    error InvalidStakeLimits();
    error StakeOutOfRange();
    error RunAlreadyActive();
    error NoActiveRun();
    error InvalidDoor();
    error InvalidRoom();
    error InsufficientVault();
    error NotReady();
    error NothingToCashOut();
    error NothingToSettle();

    event RunStarted(address indexed player, uint32 indexed runId, uint256 stake);
    event DoorPicked(address indexed player, uint32 indexed runId, uint8 room, uint8 door, uint64 pickBlock);
    event RoomResolved(
        address indexed player, uint32 indexed runId, uint8 room,
        uint8 door, uint8 trapDoor, bool survived, bool expired
    );
    event RunEnded(
        address indexed player, uint32 indexed runId, uint8 roomsCleared, uint256 payout, uint8 outcome
    );
    event VaultFunded(address indexed from, uint256 amount);
    event StakeLimitsUpdated(uint256 minStake, uint256 maxStake);

    /// @param usdc_ Six-decimal USDC ERC-20 address on the target chain.
    /// @param owner_ Initial owner; subsequent ownership transfers require acceptance.
    /// @param minStake_ Minimum stake in USDC base units (e.g. 100000).
    /// @param maxStake_ Maximum stake in USDC base units (e.g. 5000000).
    constructor(address usdc_, address owner_, uint256 minStake_, uint256 maxStake_) Ownable(owner_) {
        if (usdc_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
        _setStakeLimits(minStake_, maxStake_);
    }

    /// @notice Start a run after approving this contract to transfer the stake.
    /// @dev Reserves the entire possible seven-room payout, including the returned stake.
    function enter(uint256 stake) external whenNotPaused nonReentrant {
        address player = msg.sender;
        if (runs[player].active) {
            // A pending door that already resolved to a trap (or expired) is closed on the spot,
            // so the player can start a fresh run in one transaction.
            if (runs[player].pendingDoor != 0) {
                (uint8 pendingStatus,,) = pendingState(player);
                if (pendingStatus == 3 || pendingStatus == 4) _resolve(player, runs[player]);
            }
            if (runs[player].active) revert RunAlreadyActive();
        }
        if (stake < minStake || stake > maxStake) revert StakeOutOfRange();
        uint128 packedStake = stake.toUint128();
        uint256 liability = maxPayout(stake);
        // Every possible result must fit the specified uint128 statistics/legend fields.
        liability.toUint128();

        usdc.safeTransferFrom(player, address(this), stake);
        reservedPayouts += liability;
        if (usdc.balanceOf(address(this)) < reservedPayouts) revert InsufficientVault();

        uint32 id = ++runCounter;
        runs[player] = Run({
            stake: packedStake,
            pickBlock: 0,
            lastAction: block.timestamp.toUint40(),
            runId: id,
            cleared: 0,
            pendingDoor: 0,
            active: true
        });
        ++totalRuns;
        totalWagered += stake;
        PlayerStats storage record = stats[player];
        ++record.runs;
        record.wagered += packedStake;
        emit RunStarted(player, id, stake);
    }

    /// @notice Commit a door; if another door is pending, resolve it before committing.
    /// @dev A terminal resolution returns normally, preserving the loss or escape payout.
    function pick(uint8 door) external whenNotPaused nonReentrant {
        if (door == 0 || door > DOORS) revert InvalidDoor();
        Run storage run = runs[msg.sender];
        if (!run.active) revert NoActiveRun();
        if (run.pendingDoor != 0) {
            _resolve(msg.sender, run);
            if (!run.active) return;
        }
        if (run.cleared >= ROOMS) revert InvalidRoom();
        run.pendingDoor = door;
        run.pickBlock = block.number.toUint64();
        run.lastAction = block.timestamp.toUint40();
        emit DoorPicked(msg.sender, run.runId, run.cleared + 1, door, run.pickBlock);
    }

    /// @notice Resolve any pending door, then cash out a surviving run. Available while paused.
    function cashOut() external nonReentrant {
        Run storage run = runs[msg.sender];
        if (!run.active) revert NoActiveRun();
        if (run.pendingDoor != 0) {
            _resolve(msg.sender, run);
            if (!run.active) return;
        }
        if (run.cleared == 0) revert NothingToCashOut();
        _end(msg.sender, run, payoutFor(run.stake, run.cleared), Outcome.CASHED_OUT);
    }

    /// @notice Resolve a player's pending door, or close an idle run with payment/refund.
    /// @dev Anyone may call, even while paused; payment always goes to the player.
    ///      Resolution alone never refreshes lastAction. Pending doors take priority over idle refunds.
    function settle(address player) external nonReentrant {
        Run storage run = runs[player];
        if (run.active && run.pendingDoor != 0) {
            _resolve(player, run);
        } else if (run.active && block.timestamp > uint256(run.lastAction) + IDLE_TIMEOUT) {
            if (run.cleared != 0) {
                _end(player, run, payoutFor(run.stake, run.cleared), Outcome.ABANDONED_PAID);
            } else {
                _end(player, run, run.stake, Outcome.REFUNDED);
            }
        } else {
            revert NothingToSettle();
        }
    }

    /// @notice Donate USDC to back current and future runs. Donations cannot be withdrawn.
    function fundVault(uint256 amount) external nonReentrant {
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit VaultFunded(msg.sender, amount);
    }

    /// @notice Change stake limits for future runs only.
    function setStakeLimits(uint256 min, uint256 max) external onlyOwner {
        _setStakeLimits(min, max);
    }

    /// @notice Stop new runs and door picks, without blocking settlement or cash-out.
    function pause() external onlyOwner { _pause(); }

    /// @notice Re-enable new runs and door picks.
    function unpause() external onlyOwner { _unpause(); }

    /// @notice Inspect a pending door without modifying the run.
    /// @return status 0 None, 1 Waiting, 2 Safe, 3 Trap, 4 Expired.
    /// @return trapDoor Computed trap for Safe/Trap only, otherwise zero.
    /// @return blocksLeft Blocks until the final valid reveal block, or zero if none/expired.
    function pendingState(address player) public view returns (uint8 status, uint8 trapDoor, uint64 blocksLeft) {
        Run storage run = runs[player];
        if (!run.active || run.pendingDoor == 0) return (0, 0, 0);
        uint256 expiry = uint256(run.pickBlock) + REVEAL_WINDOW;
        if (block.number <= run.pickBlock) {
            return (1, 0, (expiry - block.number).toUint64());
        }
        bytes32 entropy = blockhash(run.pickBlock);
        if (block.number > expiry || entropy == bytes32(0)) return (4, 0, 0);
        trapDoor = uint8(uint256(keccak256(abi.encode(
            entropy, player, run.runId, run.cleared + 1, address(this)
        ))) % DOORS) + 1;
        status = run.pendingDoor == trapDoor ? 3 : 2;
        blocksLeft = (expiry - block.number).toUint64();
    }

    /// @notice Gross payout multiplier in basis points; zero rooms has no cash-out value.
    function multiplierBps(uint8 cleared) public pure returns (uint256) {
        if (cleared == 0) return 0;
        if (cleared == 1) return 14000;
        if (cleared == 2) return 21000;
        if (cleared == 3) return 31500;
        if (cleared == 4) return 47000;
        if (cleared == 5) return 70500;
        if (cleared == 6) return 106000;
        if (cleared == 7) return 159000;
        revert InvalidRoom();
    }

    /// @notice Gross payout in USDC base units, rounded down, including returned stake.
    function payoutFor(uint256 stake, uint8 cleared) public pure returns (uint256) {
        return stake * multiplierBps(cleared) / 10000;
    }

    /// @notice Maximum liability for one run.
    function maxPayout(uint256 stake) public pure returns (uint256) {
        return payoutFor(stake, ROOMS);
    }

    /// @notice Unreserved vault balance; returns zero if the token balance is below liabilities.
    function freeLiquidity() external view returns (uint256) {
        uint256 balance = usdc.balanceOf(address(this));
        return balance > reservedPayouts ? balance - reservedPayouts : 0;
    }

    /// @notice Return the ten largest profitable results, in unsorted fixed slots.
    /// @dev Empty slots have a zero player; tied payouts do not replace existing entries.
    function getLegends() external view returns (Legend[] memory legends) {
        legends = new Legend[](10);
        for (uint256 i = 0; i < 10; ++i) {
            legends[i] = _legends[i];
        }
    }

    /// @notice Probe support for the previous-block hash opcode on Arc.
    function blockhashProbe() external view returns (bytes32) {
        return block.number == 0 ? bytes32(0) : blockhash(block.number - 1);
    }

    /// @dev Resolve using the committed block's hash; all terminal paths delete the run.
    function _resolve(address player, Run storage run) internal {
        (uint8 status, uint8 trapDoor,) = pendingState(player);
        if (status == 1) revert NotReady();
        if (status == 0) revert NothingToSettle();
        uint8 room = run.cleared + 1;
        uint8 door = run.pendingDoor;
        bool survived = status == 2;
        bool expired = status == 4;
        if (survived) {
            run.cleared = room;
            run.pendingDoor = 0;
            if (room > stats[player].deepest) stats[player].deepest = room;
        }
        emit RoomResolved(player, run.runId, room, door, trapDoor, survived, expired);
        if (!survived) {
            _end(player, run, 0, Outcome.TRAPPED);
        } else if (room == ROOMS) {
            _end(player, run, payoutFor(run.stake, ROOMS), Outcome.ESCAPED);
        }
    }

    /// @dev Release all reserved liability and finalize effects before the payout transfer.
    function _end(address player, Run storage run, uint256 payout, Outcome outcome) internal {
        uint128 stake = run.stake;
        uint32 id = run.runId;
        uint8 cleared = run.cleared;
        reservedPayouts -= maxPayout(stake);
        totalPaidOut += payout;
        stats[player].won += payout.toUint128();
        if (outcome == Outcome.ESCAPED) {
            ++totalEscapes;
            ++stats[player].escapes;
        }
        if (payout > stake && (outcome == Outcome.CASHED_OUT || outcome == Outcome.ESCAPED)) {
            _recordLegend(player, payout, cleared);
        }
        delete runs[player];
        emit RunEnded(player, id, cleared, payout, uint8(outcome));
        if (payout != 0) usdc.safeTransfer(player, payout);
    }

    /// @dev Insert only profitable results strictly larger than the smallest fixed slot.
    function _recordLegend(address player, uint256 payout, uint8 rooms) internal {
        uint256 smallest;
        for (uint256 i = 1; i < 10; ++i) {
            if (_legends[i].payout < _legends[smallest].payout) smallest = i;
        }
        if (payout > _legends[smallest].payout) {
            _legends[smallest] = Legend(player, payout.toUint128(), rooms, block.timestamp.toUint40());
        }
    }

    /// @dev Existing runs retain their original stake and reservation.
    function _setStakeLimits(uint256 min, uint256 max) internal {
        if (min == 0 || min > max) revert InvalidStakeLimits();
        minStake = min;
        maxStake = max;
        emit StakeLimitsUpdated(min, max);
    }
}
