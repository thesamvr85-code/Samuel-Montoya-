cmake_minimum_required(VERSION 3.22)
project(liaforge C)

add_library(liaeon SHARED
    lia_jni.c
    game_tower.c
    ../../../../../engine/src/engine.c)

target_include_directories(liaeon PRIVATE ../../../../../engine/include)

target_link_options(liaeon PRIVATE -Wl,-z,max-page-size=16384)

target_link_libraries(liaeon log jnigraphics)
