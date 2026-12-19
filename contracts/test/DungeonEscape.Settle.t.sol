// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {DungeonEscapeTestBase} from "./DungeonEscape.Base.t.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

contract DungeonEscapeSettleTest is DungeonEscapeTestBase {
    // ----------------------------------------------------------------- settle

    function test_Settle_ResolvesPendingSafeByThirdParty() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        uint32 id = _runId(alice);
        vm.expectEmit(true, true, false, false, address(game));
        emit RoomResolved(alice, id, 1, 0, 0, true, false);
        vm.prank(keeper);
        game.settle(alice);
        assertTrue(_active(alice));
        assertEq(_cleared(alice), 1);
        (uint8 st,,) = game.pendingState(alice);
        assertEq(st, 0);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_Settle_ResolvesPendingTrapByThirdParty() public {
        _enter(alice, STAKE);
        _pick(alice, false);
        vm.prank(keeper);
        game.settle(alice);
        assertFalse(_active(alice));
        assertEq(game.reservedPayouts(), 0);
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(keeper), 0);
    }

    function test_Settle_NotReadyInSameBlock() public {
        _enter(alice, STAKE);
        vm.prank(alice);
        game.pick(1);
        vm.prank(keeper);
        vm.expectRevert(DungeonEscape.NotReady.selector);
        game.settle(alice);
    }

    function test_Settle_NothingToSettle() public {
        vm.expectRevert(DungeonEscape.NothingToSettle.selector);
        game.settle(alice); // no run
        _enter(alice, STAKE);
        vm.expectRevert(DungeonEscape.NothingToSettle.selector);
        game.settle(alice); // active, no pending, not idle
    }

    function test_Settle_NotIdleAtExactTimeout() public {
        _enter(alice, STAKE);
        vm.warp(block.timestamp + 1 days);
        vm.expectRevert(DungeonEscape.NothingToSettle.selector);
        game.settle(alice);
        vm.warp(block.timestamp + 1);
        game.settle(alice);
        assertFalse(_active(alice));
    }

    function test_Settle_IdleWithNothingClearedRefundsStake() public {
        _enter(alice, STAKE);
        vm.warp(block.timestamp + 1 days + 1);
        uint32 id = _runId(alice);
        vm.expectEmit(true, true, false, true, address(game));
        emit RunEnded(alice, id, 0, STAKE, REFUNDED);
        vm.prank(keeper);
        game.settle(alice);
        assertEq(usdc.balanceOf(alice), STAKE);
        assertEq(usdc.balanceOf(keeper), 0);
        assertEq(game.reservedPayouts(), 0);
        assertEq(game.totalPaidOut(), STAKE);
    }

    function test_Settle_IdleWithClearedRoomsPaysEarnedAmount() public {
        _enter(alice, STAKE);
        _pickSafeN(alice, 3);
        game.settle(alice); // resolve room 3 (does not refresh lastAction)
        assertEq(_cleared(alice), 3);
        vm.warp(block.timestamp + 1 days + 1);
        uint32 id = _runId(alice);
        vm.expectEmit(true, true, false, true, address(game));
        emit RunEnded(alice, id, 3, 3_150_000, ABANDONED_PAID);
        vm.prank(keeper);
        game.settle(alice);
        assertEq(usdc.balanceOf(alice), 3_150_000);
        assertEq(usdc.balanceOf(keeper), 0);
        assertFalse(_active(alice));
        assertEq(game.reservedPayouts(), 0);
    }

    function test_Settle_PendingTakesPriorityOverIdleRefund() public {
        _enter(alice, STAKE);
        _pick(alice, false);
        vm.warp(block.timestamp + 5 days);
        game.settle(alice); // resolves into a trap, NOT a refund
        assertEq(usdc.balanceOf(alice), 0);
        assertFalse(_active(alice));
    }

    function test_Settle_PickRefreshesIdleTimer() public {
        _enter(alice, STAKE);
        vm.warp(block.timestamp + 1 days - 10);
        _pick(alice, true);
        game.settle(alice);
        vm.warp(block.timestamp + 100);
        vm.expectRevert(DungeonEscape.NothingToSettle.selector);
        game.settle(alice);
    }

    // ----------------------------------------------------------------- paused

    function test_Pause_BlocksEnterAndPick() public {
        _enter(alice, STAKE);
        vm.prank(owner);
        game.pause();
        assertTrue(game.paused());

        usdc.mint(bob, STAKE);
        vm.startPrank(bob);
        usdc.approve(address(game), STAKE);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        game.enter(STAKE);
        vm.stopPrank();

        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        game.pick(1);
    }

    function test_Pause_DoesNotBlockCashOutOrSettle() public {
        _enter(alice, STAKE);
        _enter(bob, STAKE);
        _pickSafeN(alice, 2);
        _pickSafeN(bob, 1);
        vm.prank(owner);
        game.pause();

        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), 2_100_000);

        game.settle(bob);
        vm.warp(block.timestamp + 1 days + 1);
        game.settle(bob);
        assertEq(usdc.balanceOf(bob), 1_400_000);
    }

    function test_Unpause_RestoresEnterAndPick() public {
        vm.startPrank(owner);
        game.pause();
        game.unpause();
        vm.stopPrank();
        assertFalse(game.paused());
        _enter(alice, STAKE);
        vm.prank(alice);
        game.pick(1);
    }

    // ------------------------------------------------------------ owner-only

    function test_OwnerOnly_RevertsForNonOwner() public {
        bytes memory err = abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice);
        vm.startPrank(alice);
        vm.expectRevert(err);
        game.pause();
        vm.expectRevert(err);
        game.unpause();
        vm.expectRevert(err);
        game.setStakeLimits(1, 2);
        vm.stopPrank();
    }

    function test_SetStakeLimits_OwnerUpdatesAndEmits() public {
        vm.expectEmit(false, false, false, true, address(game));
        emit StakeLimitsUpdated(200_000, 1_000_000);
        vm.prank(owner);
        game.setStakeLimits(200_000, 1_000_000);
        assertEq(game.minStake(), 200_000);
        assertEq(game.maxStake(), 1_000_000);

        usdc.mint(alice, 2_000_000);
        vm.startPrank(alice);
        usdc.approve(address(game), type(uint256).max);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(199_999);
        vm.expectRevert(DungeonEscape.StakeOutOfRange.selector);
        game.enter(1_000_001);
        game.enter(1_000_000);
        vm.stopPrank();
    }

    function test_SetStakeLimits_RevertsInvalid() public {
        vm.startPrank(owner);
        vm.expectRevert(DungeonEscape.InvalidStakeLimits.selector);
        game.setStakeLimits(0, 10);
        vm.expectRevert(DungeonEscape.InvalidStakeLimits.selector);
        game.setStakeLimits(11, 10);
        game.setStakeLimits(10, 10); // min == max allowed
        vm.stopPrank();
    }

    function test_SetStakeLimits_ExistingRunKeepsReservation() public {
        _enter(alice, 4_000_000);
        vm.prank(owner);
        game.setStakeLimits(100_000, 200_000);
        assertEq(game.reservedPayouts(), 63_600_000);
        _pickSafeN(alice, 1);
        vm.prank(alice);
        game.cashOut();
        assertEq(usdc.balanceOf(alice), 5_600_000);
        assertEq(game.reservedPayouts(), 0);
    }

    // ----------------------------------------------------------- Ownable2Step

    function test_Ownable2Step_TwoStepTransfer() public {
        vm.prank(owner);
        game.transferOwnership(alice);
        assertEq(game.owner(), owner);
        assertEq(game.pendingOwner(), alice);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        game.acceptOwnership();

        vm.prank(alice);
        game.acceptOwnership();
        assertEq(game.owner(), alice);
        assertEq(game.pendingOwner(), address(0));

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, owner));
        game.pause();
        vm.prank(alice);
        game.pause();
    }

    function test_Ownable2Step_OnlyOwnerCanStartTransfer() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        game.transferOwnership(alice);
    }

    // ------------------------------------------------------- native value / fund

    function test_NoNativeValueAccepted() public {
        vm.deal(alice, 10 ether);
        vm.startPrank(alice);
        (bool ok,) = address(game).call{value: 1 ether}("");
        assertFalse(ok, "plain send");
        (ok,) = address(game).call{value: 1 ether}(abi.encodeCall(game.enter, (STAKE)));
        assertFalse(ok, "enter w/ value");
        (ok,) = address(game).call{value: 1 ether}(abi.encodeCall(game.fundVault, (1)));
        assertFalse(ok, "fundVault w/ value");
        (ok,) = address(game).call{value: 1 wei}(hex"deadbeef");
        assertFalse(ok, "unknown selector");
        vm.stopPrank();
        assertEq(address(game).balance, 0);
    }

    function test_FundVault_IncreasesFreeLiquidityAndEmits() public {
        uint256 before = game.freeLiquidity();
        usdc.mint(bob, 5e6);
        vm.startPrank(bob);
        usdc.approve(address(game), 5e6);
        vm.expectEmit(true, false, false, true, address(game));
        emit VaultFunded(bob, 5e6);
        game.fundVault(5e6);
        vm.stopPrank();
        assertEq(game.freeLiquidity(), before + 5e6);
    }

    function test_FundVault_RevertsWithoutAllowance() public {
        usdc.mint(bob, 5e6);
        vm.prank(bob);
        vm.expectRevert();
        game.fundVault(5e6);
    }

    function test_FreeLiquidity_BalanceMinusReserved() public {
        assertEq(game.freeLiquidity(), VAULT);
        _enter(alice, STAKE);
        assertEq(game.freeLiquidity(), VAULT + STAKE - 15_900_000);
    }

    function test_FreeLiquidity_ZeroWhenBalanceBelowReserved() public {
        _enter(alice, STAKE);
        usdc.burn(address(game), usdc.balanceOf(address(game)) - 1_000_000);
        assertEq(game.freeLiquidity(), 0);
        usdc.burn(address(game), 1_000_000);
        assertEq(game.freeLiquidity(), 0);
    }

    function test_BlockhashProbe_ReturnsPreviousBlockHash() public view {
        assertEq(game.blockhashProbe(), blockhash(block.number - 1));
    }
}
