// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {DEMockUSDC} from "./DungeonEscape.Base.t.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

/// @dev Drives random players through enter / pick / cashOut / settle with time and block travel.
contract DungeonHandler is Test {
    DungeonEscape public game;
    DEMockUSDC public usdc;
    address[] public actors;
    uint256 public initialVault;

    uint256 public enters;
    uint256 public picks;
    uint256 public cashOuts;
    uint256 public settles;

    constructor(DungeonEscape _game, DEMockUSDC _usdc, uint256 vault) {
        game = _game;
        usdc = _usdc;
        initialVault = vault;
        for (uint256 i; i < 5; ++i) {
            address a = address(uint160(0xD000 + i));
            actors.push(a);
            vm.prank(a);
            usdc.approve(address(game), type(uint256).max);
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    function enter(uint256 seed, uint256 stake) external {
        address a = _actor(seed);
        stake = bound(stake, game.minStake(), game.maxStake());
        usdc.mint(a, stake);
        vm.prank(a);
        try game.enter(stake) {
            ++enters;
        } catch {}
    }

    function pick(uint256 seed, uint8 door) external {
        door = uint8(bound(door, 1, 3));
        vm.prank(_actor(seed));
        try game.pick(door) {
            ++picks;
        } catch {}
    }

    function cashOut(uint256 seed) external {
        vm.prank(_actor(seed));
        try game.cashOut() {
            ++cashOuts;
        } catch {}
    }

    function settle(uint256 seed, address caller) external {
        vm.prank(caller);
        try game.settle(_actor(seed)) {
            ++settles;
        } catch {}
    }

    function advance(uint256 blocks, uint256 secs) external {
        blocks = bound(blocks, 1, 300);
        secs = bound(secs, 0, 2 days);
        vm.roll(block.number + blocks);
        vm.warp(block.timestamp + secs);
    }

    function sumActiveMaxPayout() external view returns (uint256 sum) {
        for (uint256 i; i < actors.length; ++i) {
            (uint128 stake,,,,,, bool active) = game.runs(actors[i]);
            if (active) sum += game.maxPayout(stake);
        }
    }
}

contract DungeonEscapeInvariantTest is Test {
    DEMockUSDC internal usdc;
    DungeonEscape internal game;
    DungeonHandler internal handler;

    uint256 internal constant VAULT = 2_000_000_000; // 2000 USDC, covers 5 concurrent max-stake runs

    function setUp() public {
        vm.roll(1000);
        vm.warp(1_700_000_000);
        usdc = new DEMockUSDC();
        game = new DungeonEscape(address(usdc), address(this), 100_000, 5_000_000);
        usdc.mint(address(this), VAULT);
        usdc.approve(address(game), VAULT);
        game.fundVault(VAULT);

        handler = new DungeonHandler(game, usdc, VAULT);
        targetContract(address(handler));
        bytes4[] memory sels = new bytes4[](5);
        sels[0] = DungeonHandler.enter.selector;
        sels[1] = DungeonHandler.pick.selector;
        sels[2] = DungeonHandler.cashOut.selector;
        sels[3] = DungeonHandler.settle.selector;
        sels[4] = DungeonHandler.advance.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: sels}));
    }

    /// PROPERTY: the vault can always cover every outstanding max liability.
    function invariant_UsdcBalanceCoversReservedPayouts() public view {
        assertGe(usdc.balanceOf(address(game)), game.reservedPayouts());
    }

    /// PROPERTY: reservations equal the max payout of exactly the active runs.
    function invariant_ReservedEqualsActiveLiabilities() public view {
        assertEq(game.reservedPayouts(), handler.sumActiveMaxPayout());
    }

    /// PROPERTY: token conservation — balance = funding + wagered - paid out.
    function invariant_TokenConservation() public view {
        assertEq(usdc.balanceOf(address(game)), VAULT + game.totalWagered() - game.totalPaidOut());
    }

    /// PROPERTY: counters stay consistent.
    function invariant_CountersConsistent() public view {
        assertEq(game.totalRuns(), game.runCounter());
        assertGe(game.totalRuns(), game.totalEscapes());
    }
}
