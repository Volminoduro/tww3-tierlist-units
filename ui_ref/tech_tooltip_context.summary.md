# tech_tooltip_context.twui.xml

Arborescence des composants (indentation = imbrication), puis détail de chaque composant ayant des images, des états ou du texte.

```
root
  tech_tooltip_context
    tech_tooltip_holder
      dy_title
      tx_current_fx
      required_cost_text
      disabled_by_tech
      required_buildings
        dy_header
        template_building
      required_parents_technologies
        dy_header
        template_required_parent
      required_additional_technologies
        dy_header
        template_technology
      script_locked_reason
      trait_header
      description_window
      ancillaries_list
        template_entry
          icon
      effects_list
        template_entry
          icon
      plague_tooltip_creator
      traits_list
        template_trait_title
      upgraded_initiatives
        template_initiative_item
          dy_header
          template_entry
            icon
      character_traits
        template_trait
          dy_trait
      dy_unit_card_header
      unit_card_list
        template_unit_card
      dev_units_holder
        dev_excluded_unit_set_list
          template_unit_set_text
        dev_excluded_unit_list
          template_unit_card
      stick_progress_bar
        bar_extents_and_pos
          auto_resizing_comp
            completed_comp
            in_progress_comp
    ability_tooltip_creator
    plague_ability_tooltip_creator
    ancillary_tooltip_creator
    trait_tooltip_creator
    effect_additional_info_holder
      additional_info
        icon
```

## ability_tooltip_creator  (id=ability_tooltip_creator offset=0.00,566.00 priority=255)
- état **NewState** 1×1

## additional_info  (id=additional_info offset=0.00,12.00 priority=255)
- état **NewState** 340×22

## ancillaries_list  (id=ancillaries_list offset=0.00,252.00 priority=255)
- état **NewState** 340×1

## ancillary_tooltip_creator  (id=ancillary_tooltip_creator offset=0.00,566.00 priority=255)
- état **NewState** 1×1

## character_traits  (id=character_traits offset=0.00,328.00 priority=255)
- état **NewState** 340×45

## description_window  (id=description_window offset=0.00,226.00 priority=255)
- état **NewState** 340×26

## dev_excluded_unit_list  (id=dev_excluded_unit_list offset=0.00,40.00 priority=255)
- état **default** 340×89

## dev_excluded_unit_set_list  (id=dev_excluded_unit_set_list priority=255)
- état **default** 340×40

## dev_units_holder  (id=dev_units_holder offset=0.00,439.00 priority=255)
- état **default** 1×1

## disabled_by_tech  (id=disabled_by_tech offset=0.00,71.00 priority=255)
- état **NewState** 340×22

## dy_header  (id=dy_header priority=255)
- état **NewState** 340×22

## dy_header  (id=dy_header priority=255)
- état **NewState** 340×22

## dy_header  (id=dy_header priority=255)
- état **NewState** 340×22

## dy_header  (id=dy_header priority=255)
- état **NewState** 340×22

## dy_title  (id=dy_title priority=255)
- état **NewState** 340×30

## dy_trait  (id=dy_trait offset=3.00,0.00 priority=255)
- état **NewState** 313×36
  - image `ui/skins/default/selectable_non_button_hover_gradient.png` width=316 height=35 dockpoint=Top Left colour=#FFFFFF32
  - image `ui/skins/default/construction_positive.png` width=24 height=24 offset=0.00,6.00 dockpoint=Center Left

## dy_unit_card_header  (id=dy_unit_card_header offset=0.00,373.00 priority=255)
- état **NewState** 340×22

## effects_list  (id=effects_list offset=0.00,253.00 priority=255)
- état **NewState** 340×26

## effect_additional_info_holder  (id=effect_additional_info_holder offset=0.00,5677.00 priority=255)
- état **NewState** 340×45
  - image `ui/skins/default/tooltip_frame.png` width=340 height=45 margin=16.00,20.00,16.00,20.00 tile=true
  - image `ui/skins/default/tooltip_frame.png` width=340 height=45 margin=16.00,20.00,16.00,20.00 colour=#FFFFFF80 tile=true

## icon  (id=icon offset=14.00,0.00 docking=Top Left dock_offset=14.00,0.00 priority=255)
- état **NewState** 52×10
  - image `ui/skins/default/army.png` width=24 height=24 dockpoint=Top Left

## icon  (id=icon offset=14.00,0.00 docking=Top Left dock_offset=14.00,0.00 priority=255)
- état **NewState** 50×10
  - image `ui/skins/default/army.png` width=24 height=24 dockpoint=Top Left

## icon  (id=icon offset=14.00,0.00 docking=Top Left dock_offset=14.00,0.00 priority=255)
- état **NewState** 52×10
  - image `ui/skins/default/army.png` width=24 height=24 dockpoint=Top Left

## icon  (id=icon offset=14.00,0.00 docking=Top Left dock_offset=14.00,0.00 priority=255)
- état **NewState** 50×10
  - image `ui/skins/default/army.png` width=24 height=24 dockpoint=Top Left

## plague_ability_tooltip_creator  (id=plague_ability_tooltip_creator offset=0.00,274.00 priority=255)
- état **NewState** 1×1

## plague_tooltip_creator  (id=plague_tooltip_creator offset=0.00,279.00 priority=255)
- état **NewState** 300×1

## required_additional_technologies  (id=required_additional_technologies offset=0.00,167.00 priority=255)
- état **NewState** 340×37

## required_buildings  (id=required_buildings offset=0.00,93.00 priority=255)
- état **NewState** 340×37

## required_cost_text  (id=required_cost_text offset=0.00,30.00 priority=255)
- état **NewState** 340×41

## required_parents_technologies  (id=required_parents_technologies offset=0.00,130.00 priority=255)
- état **NewState** 340×37

## root  (id=root)
- état **NewState** 1600×900 interactive=true
  - image `` width=1280 height=960 colour=#C0C0C0FF

## script_locked_reason  (id=script_locked_reason offset=0.00,204.00 priority=255)
- état **NewState** 340×22

## tech_tooltip_context  (id=tech_tooltip_context offset=10.00,10.00 priority=255)
- état **NewState** 340×502 interactive=true

## tech_tooltip_holder  (id=tech_tooltip_holder priority=255)
- état **NewState** 340×498
  - image `ui/skins/default/tooltip_frame.png` width=340 height=498 margin=16.00,20.00,16.00,20.00 tile=true
  - image `ui/skins/default/tooltip_frame.png` width=340 height=498 margin=16.00,20.00,16.00,20.00 colour=#FFFFFF80 tile=true

## template_building  (id=template_building offset=0.00,15.00 priority=255)
- état **NewState** 340×22

## template_entry  (id=template_entry priority=255)
- état **default** 314×26 interactive=true

## template_entry  (id=template_entry offset=0.00,22.00 priority=255)
- état **NewState** 314×26 interactive=true

## template_entry  (id=template_entry priority=255)
- état **default** 300×26 interactive=true

## template_initiative_item  (id=template_initiative_item priority=255)
- état **default** 340×48

## template_required_parent  (id=template_required_parent offset=0.00,15.00 priority=255)
- état **NewState** 340×22

## template_technology  (id=template_technology offset=0.00,15.00 priority=255)
- état **NewState** 340×22

## template_trait  (id=template_trait offset=11.00,0.00 dock_offset=11.00,0.00 priority=255)
- état **NewState** 316×45 interactive=true

## template_trait_title  (id=template_trait_title priority=255)
- état **NewState** 340×28

## template_unit_card  (id=template_unit_card offset=15.00,20.00 priority=255)
- état **default** None×69 interactive=true
  - image `ui/skins/default/unit_card_ph.png` height=69
  - image `ui/skins/default/unit_card_build_frame.png` height=69 margin=5.00,5.00,5.00,5.00

## template_unit_card  (id=template_unit_card offset=15.00,10.00 priority=255)
- état **default** None×69 interactive=true
  - image `ui/skins/default/unit_card_ph.png` height=69
  - image `ui/skins/default/unit_card_build_frame.png` height=69 margin=5.00,5.00,5.00,5.00

## template_unit_set_text  (id=template_unit_set_text offset=40.00,20.00 priority=255)
- état **default** 1×20

## traits_list  (id=traits_list offset=0.00,279.00 priority=255)
- état **NewState** 340×28

## trait_header  (id=trait_header offset=0.00,10.00 priority=255)
- état **follower** 340×30
- état **lord** 340×30

## trait_tooltip_creator  (id=trait_tooltip_creator offset=0.00,566.00 priority=255)
- état **NewState** 1×1

## tx_current_fx  (id=tx_current_FX offset=0.00,33.00 priority=255)
- état **NewState** 340×24

## unit_card_list  (id=unit_card_list offset=0.00,395.00 priority=255)
- état **default** 57×89

## upgraded_initiatives  (id=upgraded_initiatives offset=0.00,280.00 priority=255)
- état **NewState** 340×48

