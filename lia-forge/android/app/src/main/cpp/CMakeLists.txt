cmake_minimum_required(VERSION 3.22)
project(liaforge C)

add_library(lia SHARED
    lia_jni.c
    game_tower.c
    ../../../../../engine/src/engine.c)

target_include_directories(lia PRIVATE ../../../../../engine/include)

target_link_libraries(lia log jnigraphics)
