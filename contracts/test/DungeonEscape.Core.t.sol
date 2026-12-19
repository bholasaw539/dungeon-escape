// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DungeonEscapeTestBase, DEMockUSDC} from "./DungeonEscape.Base.t.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

contract DungeonEscapeCoreTest is DungeonEscapeTestBase {
    // ------------------------------------------------------------ constructor

    function test_Constructor_SetsState() public view {
        assertEq(address(game.usdc()), address(usdc));
        assertEq(game.owner(), owner);
        assertEq(game.minStake(), MIN_STAKE);
        assertEq(game.maxStake(), MAX_STAKE);
        assertEq(game.ROOMS(), 7);
        assertEq(game.DOORS(), 3);
        assertEq(game.REVEAL_WINDOW(), 240);
        assertEq(game.IDLE_TIMEOUT(), 1 days);
        assertEq(game.reservedPayouts(), 0);
        assertFalse(game.paused());
    }

    function test_Constructor_EmitsStakeLimits() public {
        vm.expectEmit(false, false, false, true);
        emit StakeLimitsUpdated(1, 2);
        new DungeonEscape(address(usdc), owner, 1, 2);
    }

    function test_Constructor_RevertsZeroUsdc() public {
        vm.expectRevert(DungeonEscape.ZeroAddress.selector);
        new DungeonEscape(address(0), owner, MIN_STAKE, MAX_STAKE);
    }

    function test_Constructor_RevertsZeroOwner() public {
        // OZ Ownable(owner_) rejects the zero owner before the contract's own check.
        vm.expectRevert();
        new DungeonEscape(address(usdc), address(0), MIN_STAKE, MAX_STAKE);
    }

    function test_Constructor_RevertsInvalidLimits() public {
        vm.expectRevert(DungeonEscape.InvalidStakeLimits.selector);
        new DungeonEscape(address(usdc), owner, 0, MAX_STAKE);
        vm.expectRevert(DungeonEscape.InvalidStakeLimits.selector);
        new DungeonEscape(address(usdc), owner, MAX_STAKE + 1, MAX_STAKE);
    }

    // ------------------------------------------------------------------ enter

    function test_Enter_HappyPath() public {
        usdc.mint(alice, STAKE);
        vm.startPrank(alice);
        usdc.approve(address(game), STAKE);
        vm.expectEmit(true, true, false, true, address(game));
        emit RunStarted(alice, 1, STAKE);
        game.enter(STAKE);
        vm.stopPrank();

        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(address(game)), VAULT + STAKE);
        assertEq(game.reservedPayouts(), 15_900_000);
        assertEq(game.runCounter(), 1);
        (uint128 s, uint64 pb, uint40 la, uint32 id, uint8 c, uint8 pd, bool a) = _runOf(alice);
        assertEq(s, STAKE);
        assertEq(pb, 0);
        assertEq(la, block.timestamp);
        assertEq(id, 1);
        assertEq(c, 0);
        assertEq(pd, 0);
        assertTrue(a);
    }

    function test_Enter_RevertsRunAlreadyActive() public {
        _enter(alice, STAKE);
        usdc.mint(alice, STAKE);
        vm.startPrank(alice);
        usdc.approve(address(game), STAKE);
        vm.expectRevert(DungeonEscape.RunAlreadyActive.selector);
        game.enter(STAKE);
        vm.stopPrank();
    }

    function test_Enter_AgainAfterRunEnds() public {
        _enter(alice, STAKE);
        vm.warp(block.timestamp + 1 days + 1);
        game.settle(alice); // refund
        assertFalse(_active(alice));
        _enter(alice, STAKE);
        assertEq(_runId(alice), 2);
    }

    function test_Enter_StakeRange() public {
        usdc.mint(alice, 10_000_000);
        vm.startPrank(alice);
        usdc.approve(address(game), type(uint256).max);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(MIN_STAKE - 1);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(MAX_STAKE + 1);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(0);
        game.enter(MIN_STAKE);
        vm.stopPrank();
        _enter(bob, MAX_STAKE); // exact max accepted
        assertEq(game.reservedPayouts(), 159_000 * 10 + 79_500_000);
    }

    function test_Enter_RevertsWithoutAllowance() public {
        usdc.mint(alice, STAKE);
        vm.prank(alice);
        vm.expectRevert();
        game.enter(STAKE);
    }

    function test_Enter_RevertsInsufficientVault_Empty() public {
        DungeonEscape g = new DungeonEscape(address(usdc), owner, MIN_STAKE, MAX_STAKE);
        usdc.mint(alice, STAKE);
        vm.startPrank(alice);
        usdc.approve(address(g), STAKE);
        vm.expectRevert(DungeonEscape.InsufficientVault.selector);
        g.enter(STAKE);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), STAKE);
    }

    function test_Enter_InsufficientVaultBoundary() public {
        DungeonEscape g = new DungeonEscape(address(usdc), owner, MIN_STAKE, MAX_STAKE);
        uint256 need = g.maxPayout(STAKE) - STAKE; // 14.9x stake must pre-exist
        usdc.mint(funder, need);
        vm.startPrank(funder);
        usdc.approve(address(g), need);
        g.fundVault(need - 1);
        vm.stopPrank();

        usdc.mint(alice, STAKE);
        vm.startPrank(alice);
        usdc.approve(address(g), STAKE);
        vm.expectRevert(DungeonEscape.InsufficientVault.selector);
        g.enter(STAKE);
        vm.stopPrank();

        vm.prank(funder);
        g.fundVault(1);
        vm.prank(alice);
        g.enter(STAKE);
        assertEq(g.reservedPayouts(), usdc.balanceOf(address(g)));
        assertEq(g.freeLiquidity(), 0);
    }

    function test_Enter_ReservationAccumulatesAcrossPlayers() public {
        _enter(alice, STAKE);
        _enter(bob, 2 * STAKE);
        assertEq(game.reservedPayouts(), 15_900_000 + 31_800_000);
    }

    // ------------------------------------------------------------------- pick

    function test_Pick_CommitsDoor() public {
        _enter(alice, STAKE);
        vm.expectEmit(true, true, false, true, address(game));
        emit DoorPicked(alice, 1, 1, 2, uint64(block.number));
        vm.prank(alice);
        game.pick(2);
        (,uint64 pb,, , uint8 c, uint8 pd, bool a) = _runOf(alice);
        assertEq(pb, block.number);
        assertEq(pd, 2);
        assertEq(c, 0);
        assertTrue(a);
    }

    function test_Pick_RevertsInvalidDoor() public {
        _enter(alice, STAKE);
        vm.startPrank(alice);
        vm.expectRevert(DungeonEscape.InvalidDoor.selector);
        game.pick(0);
        vm.expectRevert(DungeonEscape.InvalidDoor.selector);
        game.pick(4);
        vm.stopPrank();
    }

    function test_Pick_InvalidDoorCheckedBeforeActiveRun() public {
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.InvalidDoor.selector);
        game.pick(0);
    }

    function test_Pick_RevertsNoActiveRun() public {
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.NoActiveRun.selector);
        game.pick(1);
    }

    function test_Pick_SameBlockSecondPickNotReady() public {
        _enter(alice, STAKE);
        vm.startPrank(alice);
        game.pick(1);
        vm.expectRevert(DungeonEscape.NotReady.selector);
        game.pick(2);
        vm.stopPrank();
    }

    function test_Pick_SecondPickResolvesPreviousSafe() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        // This pick resolves room 1 (safe) and commits room 2.
        _pick(alice, true);
        assertEq(_cleared(alice), 1);
        (,,,,, uint8 pd, bool a) = _runOf(alice);
        assertEq(pd != 0, true);
        assertTrue(a);
        (uint8 st,,) = game.pendingState(alice);
        assertEq(st, 2);
        assertEq(_deepest(alice), 1);
    }

    function test_Pick_ResolvedTrapEndsRunAndDoesNotCommitNewDoor() public {
        _enter(alice, STAKE);
        _pick(alice, false);
        uint256 bal = usdc.balanceOf(alice);
        vm.prank(alice);
        game.pick(1); // resolves into a trap, returns normally
        assertFalse(_active(alice));
        assertEq(usdc.balanceOf(alice), bal);
        assertEq(game.reservedPayouts(), 0);
    }

    function test_Pick_SeventhRoomEscapeViaNextPick() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 7);
        vm.prank(alice);
        game.pick(1); // resolves room 7 -> escape
        assertFalse(_active(alice));
        assertEq(usdc.balanceOf(alice), 15_900_000);
    }

    // ---------------------------------------------------------------- cashOut

    function test_CashOut_ExactPayoutsAtEachDepth() public {
        uint256[7] memory expected =
            [uint256(1_400_000), 2_100_000, 3_150_000, 4_700_000, 7_050_000, 10_600_000, 15_900_000];
        for (uint256 n = 1; n <= 7; ++n) {
            address p = address(uint160(0xA000 + n));
            _enter(p, STAKE);
            _pickSafeN(p, n);
            assertEq(usdc.balanceOf(p), 0);
            uint32 id = _runId(p);
            vm.expectEmit(true, true, false, true, address(game));
            emit RunEnded(p, id, uint8(n), expected[n - 1], n == 7 ? ESCAPED : CASHED_OUT);
            vm.prank(p);
            game.cashOut();
            assertEq(usdc.balanceOf(p), expected[n - 1], "payout");
            assertFalse(_active(p));
            assertEq(game.reservedPayouts(), 0, "reserved released");
        }
    }

    function test_CashOut_PayoutRoundsDown() public {
        uint256 stake = 123_457;
        _enter(alice, stake);
        _pickSafeN(alice, 1);
        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), stake * 14000 / 10000);
    }

    function test_CashOut_RevertsNoActiveRun() public {
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.NoActiveRun.selector);
        game.cashOut();
    }

    function test_CashOut_RevertsNothingToCashOut() public {
        _enter(alice, STAKE);
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.NothingToCashOut.selector);
        game.cashOut();
    }

    function test_CashOut_SameBlockPendingNotReady() public {
        _enter(alice, STAKE);
        vm.startPrank(alice);
        game.pick(1);
        vm.expectRevert(DungeonEscape.NotReady.selector);
        game.cashOut();
        vm.stopPrank();
    }

    function test_CashOut_AfterClearedWithNoPendingDoor() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 2);
        game.settle(alice); // resolve room 2 only
        assertEq(_cleared(alice), 2);
        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), 2_100_000);
    }

    // ------------------------------------------------------------- trap path

    function test_Trap_EndsRunZeroPayoutReleasesReserve() public {
        _enter(alice, STAKE);
        _enter(bob, STAKE);
        assertEq(game.reservedPayouts(), 31_800_000);
        _pick(alice, false);
        (uint8 st, uint8 trap,) = game.pendingState(alice);
        assertEq(st, 3);
        uint32 id = _runId(alice);

        vm.expectEmit(true, true, false, true, address(game));
        emit RoomResolved(alice, id, 1, trap, trap, false, false);
        vm.expectEmit(true, true, false, true, address(game));
        emit RunEnded(alice, id, 0, 0, TRAPPED);
        vm.prank(alice);
        game.cashOut(); // resolving to a trap returns normally

        assertEq(usdc.balanceOf(alice), 0);
        assertFalse(_active(alice));
        assertEq(game.reservedPayouts(), 15_900_000, "only bob remains reserved");
        assertEq(game.totalPaidOut(), 0);
        (,,, uint128 wagered, uint128 won) = game.stats(alice);
        assertEq(wagered, STAKE);
        assertEq(won, 0);
    }

    function test_Trap_AfterClearingRoomsLosesEverything() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 3);
        _pick(alice, false); // resolves room 3 safe, commits trap for room 4
        assertEq(_cleared(alice), 3);
        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), 0);
        assertFalse(_active(alice));
        assertEq(game.reservedPayouts(), 0);
        assertEq(_deepest(alice), 3);
    }

    // ------------------------------------------------------------ full escape

    function test_Escape_PaysFullAndRecordsLegend() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 7);
        uint32 id = _runId(alice);
        vm.expectEmit(true, true, false, true, address(game));
        emit RunEnded(alice, id, 7, 15_900_000, ESCAPED);
        vm.prank(keeper);
        game.settle(alice);

        assertEq(usdc.balanceOf(alice), 15_900_000);
        assertEq(usdc.balanceOf(keeper), 0);
        assertFalse(_active(alice));
        assertEq(game.reservedPayouts(), 0);
        assertEq(game.totalEscapes(), 1);
        DungeonEscape.Legend[] memory l = game.getLegends();
        bool found;
        for (uint256 i; i < 10; ++i) {
            if (l[i].player == alice) {
                found = true;
                assertEq(l[i].payout, 15_900_000);
                assertEq(l[i].rooms, 7);
                assertEq(l[i].at, block.timestamp);
            }
        }
        assertTrue(found);
    }

    // ----------------------------------------------------------------- expiry

    function test_Expiry_AfterRevealWindowCountsAsTrap() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        (,uint64 pb,,,,,) = _runOf(alice);
        vm.roll(uint256(pb) + 241);
        (uint8 st, uint8 td, uint64 left) = game.pendingState(alice);
        assertEq(st, 4);
        assertEq(td, 0);
        assertEq(left, 0);

        uint32 id = _runId(alice);
        vm.expectEmit(true, true, false, true, address(game));
        emit RoomResolved(alice, id, 1, _pendingDoor(alice), 0, false, true);
        vm.prank(alice);
        game.cashOut();
        assertFalse(_active(alice));
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(game.reservedPayouts(), 0);
    }

    function test_Expiry_LastValidBlockStillResolves() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        (,uint64 pb,,,,,) = _runOf(alice);
        vm.roll(uint256(pb) + 240);
        (uint8 st,, uint64 left) = game.pendingState(alice);
        assertEq(st, 2);
        assertEq(left, 0);
        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), 1_400_000);
    }

    function test_Expiry_SettleByThirdParty() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 2);
        (,uint64 pb,,,,,) = _runOf(alice);
        vm.roll(uint256(pb) + 500);
        vm.prank(keeper);
        game.settle(alice);
        assertFalse(_active(alice));
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(game.totalPaidOut(), 0);
    }

    function _pendingDoor(address p) internal view returns (uint8 d) {
        (,,,,, d,) = game.runs(p);
    }
}
