// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DungeonEscapeTestBase} from "./DungeonEscape.Base.t.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

contract DungeonEscapeFuzzTest is DungeonEscapeTestBase {
    function testFuzz_PayoutFor_MatchesTable(uint256 stake, uint8 cleared) public view {
        stake = bound(stake, 0, type(uint128).max);
        cleared = uint8(bound(cleared, 0, 7));
        assertEq(game.payoutFor(stake, cleared), stake * _bps(cleared) / 10000);
    }

    function testFuzz_PayoutFor_MonotonicInDepthAndProfitable(uint256 stake, uint8 cleared) public view {
        stake = bound(stake, MIN_STAKE, type(uint128).max);
        cleared = uint8(bound(cleared, 1, 6));
        assertLe(game.payoutFor(stake, cleared), game.payoutFor(stake, cleared + 1));
        assertGt(game.payoutFor(stake, cleared), stake);
        assertEq(game.maxPayout(stake), game.payoutFor(stake, 7));
    }

    function testFuzz_PayoutFor_RevertsAboveSeven(uint256 stake, uint8 cleared) public {
        cleared = uint8(bound(cleared, 8, type(uint8).max));
        vm.expectRevert(DungeonEscape.InvalidRoom.selector);
        game.payoutFor(stake, cleared);
    }

    function testFuzz_Enter_InRangeSucceedsAndReserves(uint256 stake) public {
        stake = bound(stake, MIN_STAKE, MAX_STAKE);
        _enter(alice, stake);
        assertEq(game.reservedPayouts(), game.maxPayout(stake));
        assertTrue(_active(alice));
        assertGe(usdc.balanceOf(address(game)), game.reservedPayouts());
    }

    function testFuzz_Enter_BelowMinReverts(uint256 stake) public {
        stake = bound(stake, 0, MIN_STAKE - 1);
        usdc.mint(alice, MAX_STAKE);
        vm.startPrank(alice);
        usdc.approve(address(game), type(uint256).max);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(stake);
        vm.stopPrank();
    }

    function testFuzz_Enter_AboveMaxReverts(uint256 stake) public {
        stake = bound(stake, MAX_STAKE + 1, type(uint256).max);
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(stake);
    }

    function testFuzz_SetStakeLimits_EnforcedOnEnter(uint256 lo, uint256 hi, uint256 stake) public {
        lo = bound(lo, 1, 10_000_000);
        hi = bound(hi, lo, 10_000_000);
        vm.prank(owner);
        game.setStakeLimits(lo, hi);
        stake = bound(stake, 0, 20_000_000);
        usdc.mint(alice, stake);
        vm.startPrank(alice);
        usdc.approve(address(game), stake);
        if (stake < lo || stake > hi) {
            vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        }
        game.enter(stake);
        vm.stopPrank();
        assertEq(_active(alice), stake >= lo && stake <= hi);
    }

    function testFuzz_CashOut_PaysTableAmount(uint256 stake, uint8 depth) public {
        stake = bound(stake, MIN_STAKE, MAX_STAKE);
        depth = uint8(bound(depth, 1, 7));
        _enter(alice, stake);
        _pickSafeN(alice, depth);
        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), stake * _bps(depth) / 10000);
        assertEq(game.reservedPayouts(), 0);
        assertFalse(_active(alice));
    }

    function testFuzz_Idle_RefundsStakeWhenNothingCleared(uint256 stake, uint256 extra) public {
        stake = bound(stake, MIN_STAKE, MAX_STAKE);
        extra = bound(extra, 1, 365 days);
        _enter(alice, stake);
        vm.warp(block.timestamp + 1 days + extra);
        vm.prank(keeper);
        game.settle(alice);
        assertEq(usdc.balanceOf(alice), stake);
        assertEq(game.reservedPayouts(), 0);
    }
}
