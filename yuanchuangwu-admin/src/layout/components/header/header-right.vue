<script setup lang="ts">
import { useNamespace } from "@/composables";
import UserAvatar from "./components/user-avatar/index.vue";

defineOptions({ name: "HeaderRight" });

const ns = useNamespace("header-right");
</script>

<template>
  <div :class="ns.b()" class="flx-center">
    <div :class="ns.e('btn')" :style="{ '--icon-size': ns.cssVar('layout-header-icon-size') }" class="flx-align-center">
      <UserAvatar id="user" :name="false" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use "@styles/mixins/bem" as *;
@use "@styles/mixins/function" as *;

@include b(header-right) {
  height: 100%;

  @include e(btn) {
    gap: 10px;
    height: 100%;

    > div:not(.customize) {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 46px;
      height: 100%;
      cursor: pointer;
      transition:
        width cssVar(transition-duration),
        background-color cssVar(transition-duration);

      &.#{$el-namespace}-dropdown {
        color: inherit;
      }

      &:hover {
        background-color: cssVar(layout-header-bg-hover-color);
      }
    }

    @include joins(user-dropdown) {
      margin-left: 14px;
    }
  }
}
</style>
