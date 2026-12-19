// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DungeonEscapeTestBase} from "./DungeonEscape.Base.t.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

contract DungeonEscapeStateTest is DungeonEscapeTestBase {
    // ------------------------------------------------------------ pendingState

    function test_PendingState_NoneWithoutRun() public view {
        (uint8 st, uint8 td, uint64 left) = game.pendingState(alice);
        assertEq(st, 0);
        assertEq(td, 0);
        assertEq(left, 0);
    }

    function test_PendingState_NoneWithRunButNoPick() public {
        _enter(alice, STAKE);
        (uint8 st, uint8 td, uint64 left) = game.pendingState(alice);
        assertEq(st, 0);
        assertEq(td, 0);
        assertEq(left, 0);
    }

    function test_PendingState_WaitingInPickBlock() public {
        _enter(alice, STAKE);
        vm.prank(alice);
        game.pick(1);
        (uint8 st, uint8 td, uint64 left) = game.pendingState(alice);
        assertEq(st, 1);
        assertEq(td, 0);
        assertEq(left, 240);
        vm.roll(block.number + 1);
        (st,,) = game.pendingState(alice);
        assertTrue(st == 2 || st == 3);
    }

    function test_PendingState_SafeAndBlocksLeft() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        (uint8 st, uint8 td, uint64 left) = game.pendingState(alice);
        assertEq(st, 2);
        assertGt(td, 0);
        assertLe(td, 3);
        assertEq(left, 239);
        (,,,,, uint8 pd,) = game.runs(alice);
        assertTrue(pd != td);
    }

    function test_PendingState_TrapReportsPickedDoorAsTrapDoor() public {
        _enter(alice, STAKE);
        _pick(alice, false);
        (uint8 st, uint8 td,) = game.pendingState(alice);
        assertEq(st, 3);
        (,,,,, uint8 pd,) = game.runs(alice);
        assertEq(td, pd);
    }

    function test_PendingState_ExpiredAfterWindow() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        (, uint64 pb,,,,,) = game.runs(alice);
        vm.roll(uint256(pb) + 241);
        (uint8 st, uint8 td, uint64 left) = game.pendingState(alice);
        assertEq(st, 4);
        assertEq(td, 0);
        assertEq(left, 0);
    }

    function test_PendingState_TrapDoorStableAcrossBlocks() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        (, uint8 td1,) = game.pendingState(alice);
        vm.roll(block.number + 50);
        (, uint8 td2,) = game.pendingState(alice);
        assertEq(td1, td2);
    }

    // ----------------------------------------------------------------- legends

    function _cashOutDepth1(address p, uint256 stake) internal {
        _enter(p, stake);
        _pickSafeN(p, 1);
        vm.prank(p);
        game.cashOut();
    }

    function _legendIndex(address p) internal view returns (int256 idx) {
        DungeonEscape.Legend[] memory l = game.getLegends();
        idx = -1;
        for (uint256 i; i < 10; ++i) {
            if (l[i].player == p) idx = int256(i);
        }
    }

    function test_Legends_EmptyInitially() public view {
        DungeonEscape.Legend[] memory l = game.getLegends();
        for (uint256 i; i < 10; ++i) {
            assertEq(l[i].player, address(0));
            assertEq(l[i].payout, 0);
        }
    }

    function test_Legends_CashOutProfitRecorded() public {
        _cashOutDepth1(alice, STAKE);
        int256 i = _legendIndex(alice);
        assertGe(i, 0);
        DungeonEscape.Legend memory e = game.getLegends()[uint256(i)];
        assertEq(e.payout, 1_400_000);
        assertEq(e.rooms, 1);
    }

    function test_Legends_NotRecordedForTrapOrRefund() public {
        _enter(alice, STAKE);
        _pick(alice, false);
        game.settle(alice);
        _enter(bob, STAKE);
        vm.warp(block.timestamp + 1 days + 1);
        game.settle(bob);
        assertEq(_legendIndex(alice), -1);
        assertEq(_legendIndex(bob), -1);
    }

    function test_Legends_NotRecordedForAbandonedPaid() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 2);
        game.settle(alice);
        vm.warp(block.timestamp + 1 days + 1);
        game.settle(alice);
        assertEq(usdc.balanceOf(alice), 2_100_000);
        assertEq(_legendIndex(alice), -1);
    }

    function test_Legends_ReplacesSmallestWhenFull() public {
        address[10] memory ps;
        // Ten distinct profitable payouts; players[0] has the smallest.
        for (uint256 i; i < 10; ++i) {
            ps[i] = address(uint160(0xB000 + i));
            _cashOutDepth1(ps[i], MIN_STAKE + i * 100_000);
        }
        for (uint256 i; i < 10; ++i) {
            assertGe(_legendIndex(ps[i]), 0);
        }
        int256 smallestSlot = _legendIndex(ps[0]);

        // A larger result replaces exactly the smallest slot.
        address big = address(uint160(0xC000));
        _cashOutDepth1(big, MAX_STAKE);
        assertEq(_legendIndex(big), smallestSlot);
        assertEq(_legendIndex(ps[0]), -1);
        for (uint256 i = 1; i < 10; ++i) {
            assertGe(_legendIndex(ps[i]), 0);
        }
        DungeonEscape.Legend memory e = game.getLegends()[uint256(smallestSlot)];
        assertEq(e.payout, 7_000_000);

        // A result smaller than the new smallest (ps[1] = 0.2M*1.4) does not enter.
        address small = address(uint160(0xC001));
        _cashOutDepth1(small, MIN_STAKE);
        assertEq(_legendIndex(small), -1);

        // A tie with the smallest does not replace.
        address tie = address(uint160(0xC002));
        _cashOutDepth1(tie, MIN_STAKE + 100_000);
        assertEq(_legendIndex(tie), -1);
        assertGe(_legendIndex(ps[1]), 0);
    }

    // ------------------------------------------------------------------- stats

    function test_Stats_CountersAcrossRuns() public {
        // Run 1: escape with 1 USDC.
        _enter(alice, STAKE);
        _pickSafeN(alice, 7);
        game.settle(alice);
        // Run 2: cash out at depth 2 with 2 USDC.
        _enter(alice, 2 * STAKE);
        _pickSafeN(alice, 2);
        vm.prank(alice);
        game.cashOut();
        // Run 3: trap with 0.5 USDC.
        _enter(alice, 500_000);
        _pick(alice, false);
        game.settle(alice);
        // Bob: run, refunded.
        _enter(bob, 300_000);
        vm.warp(block.timestamp + 1 days + 1);
        game.settle(bob);

        (uint32 runs_, uint32 escapes, uint8 deepest, uint128 wagered, uint128 won) = game.stats(alice);
        assertEq(runs_, 3);
        assertEq(escapes, 1);
        assertEq(deepest, 7);
        assertEq(wagered, STAKE + 2 * STAKE + 500_000);
        assertEq(won, 15_900_000 + 4_200_000);

        (runs_, escapes, deepest, wagered, won) = game.stats(bob);
        assertEq(runs_, 1);
        assertEq(escapes, 0);
        assertEq(deepest, 0);
        assertEq(wagered, 300_000);
        assertEq(won, 300_000);

        assertEq(game.runCounter(), 4);
        assertEq(game.totalRuns(), 4);
        assertEq(game.totalEscapes(), 1);
        assertEq(game.totalWagered(), STAKE + 2 * STAKE + 500_000 + 300_000);
        assertEq(game.totalPaidOut(), 15_900_000 + 4_200_000 + 300_000);
        assertEq(game.reservedPayouts(), 0);
    }

    function test_Stats_DeepestKeepsMaxAcrossRuns() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 4);
        vm.prank(alice);
        game.cashOut();
        _enter(alice, STAKE);
        _pickSafeN(alice, 2);
        vm.prank(alice);
        game.cashOut();
        assertEq(_deepest(alice), 4);
    }

    // ------------------------------------------------------------ pure helpers

    function test_Multipliers_Exact() public view {
        assertEq(game.multiplierBps(0), 0);
        assertEq(game.multiplierBps(1), 14000);
        assertEq(game.multiplierBps(2), 21000);
        assertEq(game.multiplierBps(3), 31500);
        assertEq(game.multiplierBps(4), 47000);
        assertEq(game.multiplierBps(5), 70500);
        assertEq(game.multiplierBps(6), 106000);
        assertEq(game.multiplierBps(7), 159000);
    }

    function test_Multiplier_RevertsAboveRooms() public {
        vm.expectRevert(DungeonEscape.InvalidRoom.selector);
        game.multiplierBps(8);
    }

    function test_PayoutFor_AndMaxPayout() public view {
        assertEq(game.payoutFor(STAKE, 1), 1_400_000);
        assertEq(game.payoutFor(STAKE, 7), 15_900_000);
        assertEq(game.payoutFor(STAKE, 0), 0);
        assertEq(game.maxPayout(STAKE), 15_900_000);
    }
}
