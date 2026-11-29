# technology_panel.twui.xml

Arborescence des composants (indentation = imbrication), puis détail de chaque composant ayant des images, des états ou du texte.

```
root
  technology_panel
    black_background_4k
    panel_frame_wh3
      background_back_image
      background_mid_image
      background_front_image
      background_gradients
      line_smoke
        smoke
      copy_of_line_smoke
        smoke
    technology_list
      list_clip
        list_box
          tech_template
            background
            building_group_parent
              template_building_background
                background_colour
                group_image
                building_name
                  icon_building_required
            group_branch_parent
              template_branch_end
              template_branch_vertical
                required_technologies_number
                  icon_check
              template_branch_horizontal
                required_technologies_number
                  icon_check
            tree_parent
              dy_technology
              module_parent
                module_template
                  status_bar
                    label
                  background
                  corner_module
                    tx_num
                  corner_complete
                    icon
                    tick
              branch_parent
                template_branch_end
                template_branch_vertical
                template_branch_horizontal
                  required_technologies_number
                    icon_check
              slot_parent
                template_slot_entry
                  technology_entry
                    particle_emitter
                      template_particle
                    icon_check
                    type_icon
                    dy_tech
                    dy_time
                    pointer
                    icon_building_required
                    icon_list
                      dy_food_cost
                        food
                      dy_cost
                      dy_pooled_res_cost
                    researching_icon
                    icon_technology_required
                    dy_resource_icon
                    icon_harmony
                    dev_button_enable_tech
                      button_txt
                      dev_icon
                    dev_button_disable_tech
                      button_txt
                      dev_icon
                    dev_node_pos_parent
                      dev_pixel_offset_parent
                        dev_text
                        dev_position_indicator_x
                        dev_position_indicator_y
                      dev_tier_pos_parent
                        dev_text
                        dev_tier_textbox
                        dev_indent_textbox
                    zoom_to_theatre_button
                  agent_training_parent
                    template_agent_entry
            title_plaque
              tx_chain
      hslider
        frame_left
        frame_right
        handle
        left
        right
    header_frame
      tx_technology
      dev_button_unlock_positions_parent
        dev_button_unlock_positions
          button_txt
          dev_icon
    info_holder_parent
      info_holder
        label_research_rate
          tx_research_rate
          dy_research_rate
        dy_treasury
          treasury_icon
        pooled_resource_list
          template_pooled_resource
            dy_label
              icon
            dev_button_add_armaments
              button_txt
              dev_icon
      label_research_point_surplus
        tx_research_point_surplus
        dy_research_point_surplus
    button_info_holder
      button_info
    button_ok_holder
      button_ok
    frame_4k
    tech_search
      highlight
      prompt_text
      button_clear_search
    dy_dae_descr
    tabs
      template_tab
        button_flame
        tx_tab_title
        image_tab_category
        turns_icon
        search_tech_count
    dev_bottom_bar
      dev_button_enable_all_tech
        button_txt
        dev_icon
      dev_remove_1000_research_points_per_turn
        button_txt
        dev_icon
      dev_remove_100_research_points_per_turn
        button_txt
        dev_icon
      dev_add_100_research_points_per_turn
        button_txt
        dev_icon
      dev_add_1000_research_points_per_turn
        button_txt
        dev_icon
  fullscreen_underlay
```

## agent_training_parent  (id=agent_training_parent offset=-14.00,-7.00 priority=60)
- état **default** 26×55

## background  (id=background offset=-4.00,26.00 docking=Top Center dock_offset=0.00,26.00 priority=20)
- état **NewState** 1531×277
  - image `ui/skins/default/parchment_texture.png` width=1531 height=277 margin=50.00,50.00,50.00,50.00 tile=true

## background  (id=background priority=20)
- état **show** 298×354
  - image `ui/skins/default/tech_module_frame.png` width=297 height=354 margin=2.00,2.00,2.00,2.00
  - image `ui/skins/default/parchment_end_shadow.png` width=24 height=330 offset=294.00,18.00 dockpoint=Center Right dock_offset=20.00,6.00 colour=#FFFFFF64
  - image `ui/skins/default/parchment_end_shadow.png` width=24 height=330 offset=-21.00,18.00 dockpoint=Center Left dock_offset=-21.00,6.00 colour=#FFFFFF64 x_flipped=true

## background_back_image  (id=background_back_image docking=Center Left priority=60)
- état **default** 2673×900
  - image `ui/skins/wh3_dae_main_nur_nurgle/tech_tree_bg.png` width=2673 height=900 dockpoint=Center

## background_colour  (id=background_colour offset=0.00,-10.00 docking=Top Left dock_offset=0.00,-10.00 priority=20)
- état **active** 250×160
  - image `` width=250 height=160 colour=#00000000
  - image `ui/skins/default/tree_group_frame.png` width=250 height=160 dockpoint=Bottom Center margin=30.00,30.00,15.00,30.00 tile=true
- état **inactive** 250×160
  - image `ui/skins/default/tree_group_frame.png` width=250 height=160 margin=30.00,30.00,15.00,30.00 colour=#FFFFFF96 tile=true
- état **tmb_dynasties** 250×160
  - image `ui/skins/default/tech_watermark_dynasty_1.png` width=180 height=648 offset=70.00,-244.00 dockpoint=Center Right

## background_front_image  (id=background_front_image docking=Center Left priority=60)
- état **default** 2673×900
  - image `ui/skins/wh3_dae_main_kho_khorne/tech_tree_bg_front.png` width=2673 height=900 dockpoint=Center

## background_gradients  (id=background_gradients offset=0.00,70.00 docking=Top Center dock_offset=0.00,70.00 priority=60)
- état **NewState** 1600×760
  - image `` width=1920 height=760 offset=-160.00,0.00 dockpoint=Center colour=#000000B9

## background_mid_image  (id=background_mid_image docking=Center Left priority=60)
- état **default** 2673×900
  - image `ui/skins/default/tech_tree_bg_mid.png` width=2673 height=900 dockpoint=Center

## branch_parent  (id=branch_parent docking=Center Left priority=20)
- état **NewState** 1508×480

## building_group_parent  (id=building_group_parent docking=Top Left priority=20)
- état **NewState** 1522×352

## building_name  (id=building_name offset=8.00,-30.00 docking=Top Center dock_offset=0.00,-30.00 priority=60)
- état **active** 234×43 interactive=true
  - image `ui/skins/default/reward_flyer.png` width=234 height=43 margin=0.00,110.00,0.00,110.00 tile=true
- état **inactive** 234×43 interactive=true
  - image `ui/skins/default/reward_flyer.png` width=234 height=43 margin=0.00,110.00,0.00,110.00 tile=true

## button_clear_search  (id=button_clear_search offset=322.00,6.00 docking=Center Right dock_offset=-6.00,0.00 priority=51)
- état **default** 22×22 interactive=true
  - image `ui/skins/default/icon_cross_small.png` width=38 height=38 offset=-8.00,-8.00 dockpoint=Center
- état **hover** 22×22 interactive=true
  - image `ui/skins/default/icon_cross_small.png` width=38 height=38 offset=-8.00,-8.00 dockpoint=Center

## button_flame  (id=button_flame offset=8.00,20.00 docking=Bottom Center dock_offset=0.00,-10.00 priority=100)
- état **default** 102×78
  - image `` width=98 height=74 offset=2.00,2.00 dockpoint=Center

## button_info_holder  (id=button_info_holder offset=1560.00,10.00 docking=Top Right dock_offset=-10.00,10.00 priority=50)
- état **NewState** 30×30 interactive=true

## button_ok_holder  (id=button_ok_holder offset=772.00,817.00 docking=Bottom Center dock_offset=0.00,-27.00 priority=40)
- état **default** 56×56 interactive=true

## corner_complete  (id=corner_complete offset=279.00,299.00 docking=Bottom Right dock_offset=-5.00,-5.00 priority=20)
- état **civic** 30×None interactive=true
  - image `ui/skins/default/tech_module_corner_civic.png` width=30 x_flipped=true y_flipped=true
- état **military** 30×None interactive=true
  - image `ui/skins/default/tech_module_corner_military.png` width=30 x_flipped=true y_flipped=true

## corner_module  (id=corner_module offset=5.00,5.00 docking=Top Left dock_offset=5.00,5.00 priority=20)
- état **civic** 30×None interactive=true
  - image `ui/skins/default/tech_module_corner_civic.png` width=30
- état **military** 30×None interactive=true
  - image `ui/skins/default/tech_module_corner_military.png` width=30

## dev_bottom_bar  (id=dev_bottom_bar offset=799.00,899.00 docking=Bottom Center)
- état **default** 1×1

## dev_button_unlock_positions_parent  (id=dev_button_unlock_positions_parent offset=742.00,18.00 docking=Center Right External dock_offset=450.00,0.00 priority=20)
- état **default** 1×1

## dev_indent_textbox  (id=dev_indent_textbox offset=195.00,0.00 priority=20)
- état **default** 40×19 interactive=true
  - image `` width=40 height=19 colour=#F33BFFFF

## dev_node_pos_parent  (id=dev_node_pos_parent offset=114.00,-1.00 docking=Top Center External priority=20)
- état **default** 1×1

## dev_pixel_offset_parent  (id=dev_pixel_offset_parent priority=20)
- état **default** 1×1

## dev_position_indicator_x  (id=dev_position_indicator_x offset=155.00,0.00 priority=20)
- état **default** 40×19 interactive=true
  - image `` width=40 height=19 colour=#F33BFFFF

## dev_position_indicator_y  (id=dev_position_indicator_y offset=195.00,0.00 priority=20)
- état **default** 40×19 interactive=true
  - image `` width=40 height=19 colour=#F33BFFFF

## dev_text  (id=dev_text priority=20)
- état **default** 155×19

## dev_text  (id=dev_text priority=20)
- état **default** 155×19

## dev_tier_pos_parent  (id=dev_tier_pos_parent offset=0.00,19.00 priority=20)
- état **default** 1×1

## dev_tier_textbox  (id=dev_tier_textbox offset=155.00,0.00 priority=20)
- état **default** 40×19 interactive=true
  - image `` width=40 height=19 colour=#F33BFFFF

## dy_cost  (id=dy_cost priority=45)
- état **cant_afford** 80×29 interactive=true
  - image `ui/skins/default/icon_banner_bg.png` width=80 height=29 dockpoint=Center margin=0.00,15.00,0.00,0.00 tile=true
  - image `ui/skins/default/red_text_banner_shadow.png` width=80 height=29
  - image `ui/skins/default/icon_treasury.png` width=26 height=26 offset=0.00,1.00 dockpoint=Center Left
- état **default** 80×29 interactive=true
  - image `ui/skins/default/icon_banner_bg.png` width=80 height=29 dockpoint=Center margin=0.00,15.00,0.00,0.00 tile=true
  - image `ui/skins/default/icon_treasury.png` width=26 height=26 offset=0.00,1.00 dockpoint=Center Left

## dy_dae_descr  (id=dy_dae_descr offset=400.00,720.00 docking=Bottom Center dock_offset=0.00,-120.00 priority=40)
- état **wh3_main_nur_nurgle** 800×60
- état **wh3_main_sla_slaanesh** 800×60
- état **wh3_main_tze_tzeentch** 800×60

## dy_food_cost  (id=dy_food_cost priority=20)
- état **NewState** 55×20 interactive=true

## dy_label  (id=dy_label docking=Center Left priority=50)
- état **default** 92×34
  - image `ui/skins/default/icon_banner.png` width=82 height=34 offset=10.00,-1.00 dockpoint=Center Right dock_offset=0.00,-1.00 margin=0.00,40.00,0.00,10.00 tile=true

## dy_pooled_res_cost  (id=dy_pooled_res_cost priority=20)
- état **normal** 70×29 interactive=true
  - image `ui/skins/default/icon_banner_bg.png` width=70 height=29 dockpoint=Center Left margin=0.00,20.00,0.00,55.00 tile=true
  - image `ui/skins/warhammer2/icon_tk_canopic_jar.png` width=26 height=26
- état **red** 70×29 interactive=true
  - image `ui/skins/default/icon_banner_bg.png` width=70 height=29 dockpoint=Center Left margin=0.00,20.00,0.00,55.00 tile=true
  - image `ui/skins/warhammer2/icon_tk_canopic_jar.png` width=26 height=26

## dy_research_point_surplus  (id=dy_research_point_surplus offset=499.00,0.00 priority=40)
- état **NewState** 36×34 interactive=true

## dy_research_rate  (id=dy_research_rate offset=118.00,0.00 priority=40)
- état **NewState** 36×34 interactive=true

## dy_resource_icon  (id=dy_resource_icon offset=216.00,50.00 docking=Bottom Right dock_offset=10.00,7.00 priority=20)
- état **NewState** 24×24 interactive=true
  - image `ui/campaign ui/effect_bundles/resource_gemstones.png` width=24 height=24

## dy_tech  (id=dy_tech offset=65.00,10.00 docking=Center Right dock_offset=-28.00,-1.00 priority=20)
- état **active** 137×44
- état **locked** 137×44
- état **locked_rank** 137×44
- état **locked_upgrade_rank** 137×44

## dy_technology  (id=dy_technology offset=202.00,-30.00 docking=Top Center dock_offset=0.00,-30.00)
- état **NewState** 1076×46 interactive=true

## dy_time  (id=dy_time offset=194.00,-4.00 docking=Top Right dock_offset=14.00,-4.00 priority=22)
- état **NewState** 50×24 interactive=true
  - image `ui/skins/default/turns_banner.png` width=67 height=34 offset=-7.00,-6.00 margin=0.00,30.00,0.00,20.00 tile=true

## dy_treasury  (id=dy_treasury offset=204.00,0.00 priority=50)
- état **NewState** 115×34 interactive=true
  - image `ui/skins/default/icon_banner.png` width=115 height=34 offset=0.00,-1.00 margin=0.00,40.00,0.00,10.00 tile=true

## food  (id=Food offset=1.00,5.00 docking=Center Right dock_offset=0.00,4.00 priority=20)
- état **normal** 54×18
  - image `ui/skins/default/icon_banner_bg.png` width=54 height=29 offset=0.00,-5.00 dockpoint=Center margin=0.00,15.00,0.00,0.00 tile=true
  - image `ui/skins/default/icon_amber.png` width=26 height=26 offset=0.00,-4.00 dockpoint=Center Left
- état **red** 54×18
  - image `ui/skins/default/icon_banner_bg.png` width=54 height=29 offset=0.00,-5.00 dockpoint=Center margin=0.00,15.00,0.00,0.00 tile=true
  - image `ui/skins/default/red_text_banner_shadow.png` width=54 height=18
  - image `ui/skins/default/icon_amber.png` width=26 height=26 offset=0.00,-4.00 dockpoint=Center Left

## frame_4k  (id=frame_4k offset=-6.00,-6.00 docking=Center priority=40)
- état **default** 1612×912
  - image `ui/skins/default/panel_back_border.png` width=1612 height=912 margin=30.00,30.00,30.00,30.00 tile=true

## fullscreen_underlay  (id=fullscreen_underlay docking=Center priority=40)
- état **NewState** 1600×900 interactive=true
  - image `` width=1600 height=900 colour=#0000FF80

## group_branch_parent  (id=group_branch_parent docking=Top Left priority=20)
- état **NewState** 1508×287

## group_image  (id=group_image offset=39.00,-17.00 docking=Top Left dock_offset=39.00,-17.00 priority=20)
- état **active** 195×617
  - image `ui/skins/default/tech_watermark_khorne.png` width=195 height=617 dockpoint=Center
- état **inactive** 195×617
  - image `ui/skins/default/tech_watermark_khorne.png` width=195 height=617 dockpoint=Center

## header_frame  (id=header_frame offset=654.00,15.00 docking=Top Center dock_offset=0.00,15.00)
- état **NewState** 292×37 interactive=true
  - image `ui/skins/default/panel_title_large.png` width=722 height=69 offset=-215.00,-15.00 dockpoint=Center dock_offset=0.00,1.00 margin=0.00,230.00,0.00,230.00 tile=true

## highlight  (id=highlight priority=51)
- état **NewState** 19×35
  - image `` width=19 height=35 colour=#FFBF0080

## icon  (id=icon offset=0.00,4.00 docking=Center Left priority=50)
- état **negative** 26×26
  - image `ui/skins/warhammer2/icon_tk_canopic_jar.png` width=26 height=26 dockpoint=Center Right
- état **positive** 26×26
  - image `ui/skins/warhammer2/icon_tk_canopic_jar.png` width=26 height=26 dockpoint=Center Right

## icon  (id=icon offset=9.00,9.00 docking=Center dock_offset=6.00,5.00 priority=20)
- état **NewState** 24×24 interactive=true
  - image `ui/skins/default/technology_positive.png` width=24 height=24

## icon_building_required  (id=icon_building_required offset=176.00,15.00 docking=Center Right dock_offset=-34.00,6.00 priority=60)
- état **active** 24×24 interactive=true
  - image `ui/skins/default/icon_marker_settlement.png` width=24 height=24 colour=#FF0000FF
- état **hover** 24×24 interactive=true
  - image `ui/skins/default/icon_marker_settlement.png` width=24 height=24 colour=#FF0000FF

## icon_building_required  (id=icon_building_required offset=206.00,21.00 docking=Center Right priority=60)
- état **active** 24×24 interactive=true
  - image `ui/skins/default/icon_marker_settlement.png` width=24 height=24 colour=#FF0000FF
- état **hover** 24×24 interactive=true
  - image `ui/skins/default/icon_marker_settlement.png` width=24 height=24 colour=#FF0000FF

## icon_check  (id=icon_check offset=18.00,-2.00 docking=Center Right External dock_offset=-3.00,0.00 priority=45)
- état **default** 31×28
  - image `ui/skins/default/icon_check_green.png` width=27 height=25 offset=2.00,1.00 dockpoint=Center

## icon_check  (id=icon_check offset=19.00,-4.00 docking=Center dock_offset=22.00,-2.00 priority=45)
- état **default** 31×28
  - image `ui/skins/default/icon_check_green.png` width=27 height=25 offset=2.00,1.00 dockpoint=Center

## icon_check  (id=icon_check offset=19.00,-4.00 docking=Center dock_offset=22.00,-2.00 priority=45)
- état **default** 31×28
  - image `ui/skins/default/icon_check_green.png` width=27 height=25 offset=2.00,1.00 dockpoint=Center

## icon_check  (id=icon_check offset=193.00,-19.00 docking=Bottom Right dock_offset=19.00,-30.00 priority=20)
- état **NewState** 56×56
  - image `ui/skins/default/icon_check.png` width=56 height=56 dockpoint=Center

## icon_harmony  (id=icon_harmony offset=209.00,20.00 docking=Center Right dock_offset=5.00,0.00 priority=20)
- état **yang** 26×26
  - image `ui/skins/default/icon_yang.png` width=26 height=26
- état **yin** 26×26
  - image `ui/skins/default/icon_yin.png` width=26 height=26

## icon_list  (id=icon_list offset=165.00,45.00 docking=Bottom Right dock_offset=5.00,7.00 priority=20)
- état **NewState** 70×29

## icon_technology_required  (id=icon_technology_required offset=208.00,21.00 docking=Center Right dock_offset=2.00,0.00 priority=60)
- état **active** 24×24 interactive=true
  - image `ui/skins/default/icon_technology_required.png` width=24 height=24 colour=#FF0000FF
- état **hover** 24×24 interactive=true
  - image `ui/skins/default/icon_technology_required.png` width=24 height=24 colour=#FF0000FF

## image_tab_category  (id=image_tab_category offset=17.00,12.00 docking=Center)
- état **default** 84×84
  - image `ui/skins/default/tech_tree_tab_chd_industry.png` width=84 height=84

## info_holder  (id=info_holder docking=Top Left priority=50)
- état **NewState** 419×34

## info_holder_parent  (id=info_holder_parent offset=35.00,10.00 docking=Top Left dock_offset=35.00,10.00 priority=40)
- état **default** 34×34

## label  (id=label offset=79.00,0.00 docking=Top Center priority=20)
- état **1** 126×28 interactive=true
- état **2** 126×28 interactive=true
- état **3** 126×28 interactive=true
- état **4** 126×28 interactive=true
- état **5** 126×28 interactive=true
- état **6** 126×28 interactive=true

## label_research_point_surplus  (id=label_research_point_surplus offset=0.00,34.00 priority=40)
- état **NewState** 575×34 interactive=true
  - image `ui/skins/default/icon_banner.png` width=575 height=34 offset=-6.00,-1.00 dockpoint=Center Left dock_offset=-6.00,-1.00 margin=0.00,40.00,0.00,10.00 tile=true
  - image `ui/skins/default/icon_tech.png` width=44 height=44 offset=-33.00,-5.00 dockpoint=Center Left dock_offset=-33.00,0.00

## label_research_rate  (id=label_research_rate priority=40)
- état **NewState** 194×34 interactive=true
  - image `ui/skins/default/icon_banner.png` width=194 height=34 offset=-6.00,-1.00 dockpoint=Center Left dock_offset=-6.00,-1.00 margin=0.00,40.00,0.00,10.00 tile=true
  - image `ui/skins/default/icon_tech.png` width=44 height=44 offset=-33.00,-5.00 dockpoint=Center Left dock_offset=-33.00,0.00

## list_box  (id=list_box offset=0.00,211.00 docking=Center Left priority=20)
- état **NewState** 1592×317

## list_clip  (id=list_clip offset=2.00,0.00 priority=20)
- état **NewState** 1526×740

## module_parent  (id=module_parent docking=Center priority=20)
- état **NewState** 1508×480

## module_template  (id=module_template offset=124.00,-2.00 priority=20)
- état **show** 314×336
  - image `ui/skins/default/parchment_divider.png` width=314 height=336 margin=30.00,30.00,15.00,30.00 tile=true

## panel_frame_wh3  (id=panel_frame_wh3 docking=Center priority=60)
- état **NewState** 1600×900 interactive=true

## particle_emitter  (id=particle_emitter offset=107.00,24.00 docking=Center dock_offset=8.00,7.00 priority=45)
- état **NewState** None×None

## pointer  (id=pointer offset=99.00,-32.00 docking=Top Center External)
- état **NewState** None×None interactive=true
  - image `ui/skins/default/arrow.png` colour=#FFB900FF

## pooled_resource_list  (id=pooled_resource_list offset=329.00,0.00 priority=50)
- état **default** 90×34

## prompt_text  (id=prompt_text docking=Bottom Left priority=51)
- état **NewState** 350×35

## required_technologies_number  (id=required_technologies_number offset=-5.00,11.00 docking=Center priority=45)
- état **complete** 24×24
- état **default** 24×24

## required_technologies_number  (id=required_technologies_number offset=48.00,-5.00 docking=Center priority=45)
- état **complete** 21×24
- état **default** 21×24

## required_technologies_number  (id=required_technologies_number offset=11.00,-5.00 docking=Center priority=45)
- état **complete** 24×24
- état **default** 24×24

## researching_icon  (id=researching_icon offset=195.00,48.00 priority=20)
- état **NewState** 26×26
  - image `ui/skins/default/icon_currently_researching.png` width=26 height=26

## root  (id=root)
- état **NewState** 1600×900 interactive=true
  - image `` width=1600 height=900 colour=#E6FFF4FF

## search_tech_count  (id=search_tech_count offset=87.00,-13.00 docking=Top Right dock_offset=11.00,-13.00 priority=40)
- état **available** 42×41 interactive=true disabled=true
  - image `ui/skins/default/spell_dial_grudges_display.png` width=42 height=41 offset=0.00,-1.00 dockpoint=Center dock_offset=0.00,-1.00

## slot_parent  (id=slot_parent docking=Center Left priority=20)
- état **NewState** 1508×480

## status_bar  (id=status_bar offset=15.00,4.00 docking=Top Center dock_offset=0.00,4.00 priority=20)
- état **civic_active** 284×24 interactive=true
  - image `ui/skins/default/tech_module_civic_header.png` width=284 height=24
- état **civic_complete** 284×24 interactive=true
  - image `ui/skins/default/tech_module_civic_header.png` width=284 height=24
- état **civic_inactive** 284×24 interactive=true
  - image `ui/skins/default/tech_module_civic_header.png` width=284 height=24
- état **civic_locked** 284×24 interactive=true
  - image `ui/skins/default/tech_module_civic_header.png` width=284 height=24
- état **military_active** 284×24 interactive=true
  - image `ui/skins/default/tech_module_military_header.png` width=284 height=24
- état **military_complete** 284×24 interactive=true
  - image `ui/skins/default/tech_module_military_header.png` width=284 height=24
- état **military_inactive** 284×24 interactive=true
  - image `ui/skins/default/tech_module_military_header.png` width=284 height=24
- état **military_locked** 284×24 interactive=true
  - image `ui/skins/default/tech_module_military_header.png` width=284 height=24

## tabs  (id=tabs offset=12.00,390.00 docking=Center Left dock_offset=12.00,0.00 priority=40)
- état **NewState** 118×120
  - image `ui/skins/default/tech_tree_chd_tab_bg.png` width=151 height=283 offset=-12.00,-81.00 dockpoint=Center dock_offset=4.00,0.00 margin=60.00,0.00,60.00,0.00 tile=true

## technology_entry  (id=technology_entry priority=20)
- état **available** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_active.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_active.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=220 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
- état **complete** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=220 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
- état **complete_hover** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=220 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
- état **hover** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_active.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_active.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/tech_skills_tab_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=182 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
- état **locked** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_active.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_inactive.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=182 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00 colour=#818181FF
  - image `ui/skins/default/padlock.png` height=40 offset=-2.00,30.00 dockpoint=Bottom Left dock_offset=-2.00,3.00
- état **locked_rank** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_active.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_inactive.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=182 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00 colour=#818181FF
  - image `ui/skins/default/skill_locked_rank.png` width=135 height=72 offset=75.00,-3.00 dockpoint=Center dock_offset=28.00,-1.00
- état **locked_upgrade_rank** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=220 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/skill_upgrade_locked_chains.png` width=72 height=58 offset=158.00,2.00 dockpoint=Center Right dock_offset=0.00,-2.00
- état **maxed** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=220 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
- état **query_matched** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=182 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_tree_slot_search_highlight.png` width=252 height=96 offset=-15.00,-16.00 dockpoint=Center dock_offset=-4.00,-2.00 margin=0.00,30.00,0.00,90.00
- état **researching** 230×67 interactive=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected.png` width=230 height=67 margin=0.00,40.00,0.00,60.00 tile=true
  - image `ui/skins/default/tech_skills_tab_selected_hover.png` width=230 height=67 margin=0.00,40.00,0.00,138.00 colour=#FFFFFF00 tile=true
  - image `ui/skins/default/skills_tab_ornament.png` width=182 height=67 offset=-35.00,0.00 dockpoint=Center Left dock_offset=-35.00,0.00
  - image `ui/skins/warhammer3/tech_frame_wh3.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/skins/default/tech_frame_base_small_icons.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00
  - image `ui/campaign ui/technologies/placeholder_tech.png` width=72 height=72 offset=-3.00,-5.00 dockpoint=Center Left dock_offset=-3.00,-3.00

## technology_list  (id=technology_list offset=34.00,70.00 docking=Top Center dock_offset=0.00,70.00 priority=20)
- état **frame** 1531×739 interactive=true

## technology_panel  (id=technology_panel docking=Center priority=40)
- état **NewState** 1600×900 interactive=true

## tech_search  (id=tech_search offset=75.00,848.00 docking=Bottom Left dock_offset=75.00,-17.00 priority=51)
- état **NewState** 350×35 interactive=true
  - image `ui/skins/default/panel_search_bar.png` width=450 height=66 offset=-64.00,-15.00 dockpoint=Center dock_offset=-14.00,0.00

## tech_template  (id=tech_template offset=20.00,13.00 priority=20)
- état **NewState** 1522×302

## template_agent_entry  (id=template_agent_entry offset=-2.00,0.00 dock_offset=-2.00,0.00 priority=60)
- état **active** 28×27 interactive=true disabled=true
  - image `ui/skins/wh3_main_ksl_kislev/ice_court_question_mark.png` width=28 height=27 dockpoint=Center
- état **hover** 28×27 interactive=true disabled=true
  - image `ui/skins/wh3_main_ksl_kislev/ice_court_question_mark.png` width=38 height=38 offset=-5.00,-5.00 dockpoint=Center

## template_branch_end  (id=template_branch_end offset=89.00,62.00 priority=45)
- état **bottom_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-8.00 dockpoint=Center dock_offset=6.00,-8.00 tile=true rotation_angle=-1.57079601
- état **bottom_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-8.00 dockpoint=Center dock_offset=6.00,-8.00 colour=#FFFFFF96 tile=true rotation_angle=-1.57079601
- état **left_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=0.00,6.00 dockpoint=Center dock_offset=0.00,6.00 tile=true
- état **left_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=13 height=13 offset=-11.00,6.00 dockpoint=Center dock_offset=-12.00,6.00 colour=#FFFFFF96 tile=true
- état **right_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=0.00,6.00 dockpoint=Center dock_offset=0.00,6.00 tile=true rotation_angle=3.14159298
- état **right_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=0.00,6.00 dockpoint=Center dock_offset=0.00,6.00 colour=#FFFFFF96 tile=true rotation_angle=3.14159298
- état **top_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-6.00 dockpoint=Center dock_offset=6.00,-6.00 tile=true rotation_angle=1.57079601
- état **top_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-6.00 dockpoint=Center dock_offset=6.00,-6.00 colour=#FFFFFF96 tile=true rotation_angle=1.57079601

## template_branch_end  (id=template_branch_end offset=89.00,103.00 priority=45)
- état **bottom_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-5.00 dockpoint=Center dock_offset=6.00,-5.00 tile=true rotation_angle=-1.57079601
- état **bottom_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-5.00 dockpoint=Center dock_offset=6.00,-5.00 colour=#FFFFFF96 tile=true rotation_angle=-1.57079601
- état **left_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=-8.00,6.00 dockpoint=Center dock_offset=-8.00,6.00 tile=true
- état **left_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=-8.00,6.00 dockpoint=Center dock_offset=-8.00,6.00 colour=#FFFFFF96 tile=true
- état **right_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=0.00,6.00 dockpoint=Center dock_offset=0.00,6.00 tile=true rotation_angle=3.14159298
- état **right_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=0.00,6.00 dockpoint=Center dock_offset=0.00,6.00 colour=#FFFFFF96 tile=true rotation_angle=3.14159298
- état **top_active** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-6.00 dockpoint=Center dock_offset=6.00,-6.00 tile=true rotation_angle=1.57079601
- état **top_inactive** 15×13
  - image `ui/skins/default/parchment_divider_arrow_end.png` width=15 height=13 offset=6.00,-6.00 dockpoint=Center dock_offset=6.00,-6.00 colour=#FFFFFF96 tile=true rotation_angle=1.57079601

## template_branch_horizontal  (id=template_branch_horizontal offset=210.00,134.00 priority=45)
- état **active** 47×13
  - image `ui/skins/default/parchment_divider_length.png` width=47 height=13 margin=0.00,15.00,0.00,1.00 tile=true
- état **inactive** 47×13
  - image `ui/skins/default/parchment_divider_length.png` width=47 height=13 margin=0.00,15.00,0.00,1.00 colour=#FFFFFF96 tile=true

## template_branch_horizontal  (id=template_branch_horizontal offset=210.00,219.00 priority=45)
- état **active** 117×13
  - image `ui/skins/default/parchment_divider_length.png` width=107 height=13 offset=5.00,0.00 dockpoint=Center margin=0.00,15.00,0.00,1.00 tile=true
- état **inactive** 117×13
  - image `ui/skins/default/parchment_divider_length.png` width=107 height=13 offset=5.00,0.00 dockpoint=Center margin=0.00,15.00,0.00,1.00 colour=#FFFFFF96 tile=true

## template_branch_vertical  (id=template_branch_vertical offset=210.00,219.00 priority=45)
- état **active** 13×78
  - image `ui/skins/default/parchment_divider_height.png` width=13 height=69 offset=0.00,4.00 dockpoint=Center margin=1.00,0.00,15.00,0.00 tile=true
- état **inactive** 13×78
  - image `ui/skins/default/parchment_divider_height.png` width=13 height=69 offset=0.00,4.00 dockpoint=Center margin=1.00,0.00,15.00,0.00 colour=#FFFFFF96 tile=true

## template_branch_vertical  (id=template_branch_vertical offset=216.00,134.00 priority=45)
- état **active** 13×47
  - image `ui/skins/default/parchment_divider_height.png` width=13 height=47 margin=1.00,0.00,15.00,0.00 tile=true
- état **inactive** 13×47
  - image `ui/skins/default/parchment_divider_height.png` width=13 height=47 margin=1.00,0.00,15.00,0.00 colour=#FFFFFF96 tile=true

## template_building_background  (id=template_building_background offset=-25.00,-11.00 priority=20)
- état **default** 250×136

## template_particle  (id=template_particle priority=45)
- état **NewState** 20×20
  - image `ui/skins/default/particle_star.png` width=20 height=20 colour=#FF0000FF
  - image `ui/skins/default/particle_star_inner.png` width=20 height=20

## template_pooled_resource  (id=template_pooled_resource priority=50)
- état **NewState** 90×34 interactive=true

## template_slot_entry  (id=template_slot_entry offset=53.00,125.00 priority=20)
- état **default** 230×61

## template_tab  (id=template_tab)
- état **active** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_active.png` width=118 height=108 dockpoint=Center margin=36.00,16.00,40.00,16.00 tile=true
- état **down** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_pressed.png` width=118 height=108 dockpoint=Center margin=36.00,16.00,40.00,16.00
- état **down_off** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_pressed.png` width=118 height=108 dockpoint=Center margin=36.00,16.00,40.00,16.00
- état **hover** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_hover.png` width=118 height=108 dockpoint=Center margin=36.00,16.00,40.00,16.00 tile=true
  - image `ui/skins/default/parchment_texture_row_selected_hover.png` width=126 height=27 offset=-4.00,108.00 dockpoint=Bottom Center External colour=#FFFFFF3C
- état **inactive** 118×108 interactive=true disabled=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_inactive.png` width=118 height=108 dockpoint=Center margin=36.00,16.00,40.00,16.00 tile=true
- état **selected** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected.png` width=118 height=108 dockpoint=Center margin=23.00,16.00,40.00,16.00 tile=true
  - image `ui/skins/default/parchment_texture_row_selected_hover.png` width=126 height=27 offset=-4.00,108.00 dockpoint=Bottom Center External colour=#FFFFFF28
- état **selected_down** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_pressed.png` width=118 height=108 dockpoint=Center margin=22.00,16.00,40.00,16.00 tile=true
- état **selected_down_off** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_pressed.png` width=118 height=108 dockpoint=Center margin=22.00,16.00,40.00,16.00 tile=true
- état **selected_hover** 118×108 interactive=true
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_hover.png` width=118 height=108 dockpoint=Center margin=22.00,16.00,40.00,16.00 tile=true
  - image `ui/skins/default/parchment_texture_row_selected_hover.png` width=126 height=27 offset=-4.00,108.00 dockpoint=Bottom Center External colour=#FFFFFF50
- état **selected_inactive** 118×108
  - image `ui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_inactive.png` width=118 height=108 dockpoint=Center margin=22.00,16.00,40.00,16.00 tile=true

## tick  (id=tick offset=13.00,11.00 docking=Top Left dock_offset=13.00,11.00 priority=20)
- état **NewState** 30×30
  - image `ui/skins/default/icon_tick.png` width=30 height=30

## treasury_icon  (id=treasury_icon offset=-17.00,3.00 docking=Center Left External dock_offset=9.00,-1.00 priority=50)
- état **negative** 26×26
  - image `ui/skins/default/icon_treasury.png` width=26 height=26
- état **positive** 26×26
  - image `ui/skins/default/icon_treasury.png` width=26 height=26

## tree_parent  (id=tree_parent offset=0.00,-183.00 docking=Bottom Left dock_offset=0.00,-5.00 priority=20)
- état **NewState** 1508×480

## turns_icon  (id=turns_icon offset=65.00,78.00 docking=Bottom Right dock_offset=15.00,4.00 priority=40)
- état **NewState** 68×34 interactive=true disabled=true
  - image `ui/skins/default/turns_banner.png` width=68 height=34 offset=4.00,0.00 margin=0.00,40.00,0.00,30.00 tile=true

## tx_chain  (id=tx_chain offset=55.00,14.00 docking=Center priority=50)
- état **default** 245×24 interactive=true

## tx_num  (id=tx_num offset=2.00,2.00 docking=Top Left dock_offset=2.00,2.00 priority=20)
- état **1** 20×17 interactive=true
  - image `ui/skins/default/icon_bonus_objective_1.png` width=20 height=17
- état **2** 20×17 interactive=true
  - image `ui/skins/default/icon_bonus_objective_2.png` width=20 height=17
- état **3** 20×17
  - image `ui/skins/default/icon_bonus_objective_3.png` width=20 height=17
- état **4** 20×17
  - image `ui/skins/default/icon_bonus_objective_4.png` width=20 height=17

## tx_research_point_surplus  (id=tx_research_point_surplus offset=6.00,0.00 priority=40)
- état **NewState** 483×34 interactive=true

## tx_research_rate  (id=tx_research_rate offset=6.00,0.00 priority=40)
- état **NewState** 102×34 interactive=true

## tx_tab_title  (id=tx_tab_title offset=8.00,106.00 docking=Bottom Center External dock_offset=0.00,-2.00 priority=60)
- état **NewState** 102×24
  - image `ui/skins/default/parchment_row_hover_underline.png` width=121 height=31 offset=-9.00,-1.00 dockpoint=Center dock_offset=0.00,2.00

## tx_technology  (id=tx_technology offset=-1.00,4.00 docking=Center dock_offset=0.00,-1.00)
- état **NewState** 295×27 interactive=true

## type_icon  (id=type_icon offset=-1.00,-1.00 docking=Top Left dock_offset=-1.00,-1.00 priority=20)
- état **active** 24×24 interactive=true disabled=true
  - image `ui/battle ui/ability_icons/icon_spell_augment.png` width=24 height=24
- état **inactive** 24×24 interactive=true disabled=true
  - image `ui/battle ui/ability_icons/icon_spell_augment.png` width=24 height=24

